import { isHttpUrl } from "./m3u.js";
import { USER_AGENT } from "./net-guard.js";

export const DISCOVERY_URL = "https://all.api.radio-browser.info/json/servers";

export const FALLBACK_SERVERS: readonly string[] = [
  "https://de1.api.radio-browser.info",
  "https://fr1.api.radio-browser.info",
  "https://nl1.api.radio-browser.info",
];

const REQUEST_TIMEOUT_MS = 8_000;
const SERVER_CACHE_TTL_MS = 10 * 60 * 1000;
const HOSTNAME_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
const MAX_TAGS = 10;
const MAX_NAME_LENGTH = 200;

export type FetchLike = typeof fetch;

export class RadioBrowserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RadioBrowserError";
  }
}

export interface RadioSearchParams {
  name?: string | undefined;
  country?: string | undefined;
  tag?: string | undefined;
  limit: number;
}

export interface RadioStation {
  stationuuid: string;
  name: string;
  streamUrl: string;
  logoUrl: string | null;
  country: string;
  tags: string[];
  codec: string;
  bitrate: number;
}

interface ServerCache {
  servers: string[];
  expiresAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pickString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function splitTags(value: unknown): string[] {
  if (typeof value !== "string") {
    return [];
  }
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag !== "")
    .slice(0, MAX_TAGS);
}

/** Maps one API entry to a station. Entries not marked as working, or without a valid http(s) stream, return null. */
function toStation(entry: unknown): RadioStation | null {
  if (!isRecord(entry) || entry.lastcheckok !== 1) {
    return null;
  }

  const streamUrl = pickString(entry.url_resolved) ?? pickString(entry.url);
  const stationuuid = pickString(entry.stationuuid);
  const name = pickString(entry.name);
  if (streamUrl === null || !isHttpUrl(streamUrl) || stationuuid === null || name === null) {
    return null;
  }

  const favicon = pickString(entry.favicon);
  const bitrate =
    typeof entry.bitrate === "number" && Number.isFinite(entry.bitrate) ? entry.bitrate : 0;

  return {
    stationuuid,
    name: name.slice(0, MAX_NAME_LENGTH),
    streamUrl,
    logoUrl: favicon !== null && isHttpUrl(favicon) ? favicon : null,
    country: pickString(entry.country) ?? "",
    tags: splitTags(entry.tags),
    codec: pickString(entry.codec) ?? "",
    bitrate,
  };
}

function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const current = result[i] as T;
    result[i] = result[j] as T;
    result[j] = current;
  }
  return result;
}

/**
 * Client for the community Radio Browser API. It discovers servers through the
 * published server list, falls back to built-in servers, and sends a descriptive User-Agent.
 */
export class RadioBrowserClient {
  private readonly fetcher: FetchLike;
  private readonly clock: () => number;
  private serverCache: ServerCache | null = null;

  constructor(
    fetcher: FetchLike = (input, init) => fetch(input, init),
    clock: () => number = Date.now,
  ) {
    this.fetcher = fetcher;
    this.clock = clock;
  }

  /** Searches stations and returns only those the API marks as working. */
  async search(params: RadioSearchParams): Promise<RadioStation[]> {
    const servers = await this.getServers();
    for (const server of servers) {
      try {
        return await this.searchOn(server, params);
      } catch {
        // This server failed. Try the next one in the pool.
      }
    }
    throw new RadioBrowserError("No Radio Browser server could answer the search");
  }

  private async getServers(): Promise<string[]> {
    const cached = this.serverCache;
    if (cached !== null && cached.expiresAt > this.clock()) {
      return cached.servers;
    }

    const discovered = await this.discoverServers();
    const servers = discovered.length > 0 ? discovered : [...FALLBACK_SERVERS];
    this.serverCache = { servers, expiresAt: this.clock() + SERVER_CACHE_TTL_MS };
    return servers;
  }

  private async discoverServers(): Promise<string[]> {
    try {
      const body = await this.getJson(DISCOVERY_URL);
      if (!Array.isArray(body)) {
        return [];
      }
      const hostnames = body
        .map((entry: unknown) =>
          isRecord(entry) && typeof entry.name === "string" ? entry.name.trim() : null,
        )
        .filter((name): name is string => name !== null && HOSTNAME_PATTERN.test(name));
      return shuffle([...new Set(hostnames)]).map((hostname) => `https://${hostname}`);
    } catch {
      return [];
    }
  }

  private async searchOn(server: string, params: RadioSearchParams): Promise<RadioStation[]> {
    const url = new URL("/json/stations/search", server);
    if (params.name !== undefined) {
      url.searchParams.set("name", params.name);
    }
    if (params.country !== undefined) {
      url.searchParams.set("country", params.country);
    }
    if (params.tag !== undefined) {
      url.searchParams.set("tag", params.tag);
    }
    url.searchParams.set("limit", String(params.limit));
    url.searchParams.set("hidebroken", "true");
    url.searchParams.set("order", "votes");
    url.searchParams.set("reverse", "true");

    const body = await this.getJson(url.toString());
    if (!Array.isArray(body)) {
      throw new RadioBrowserError("Unexpected response from Radio Browser");
    }
    return body.flatMap((entry: unknown) => {
      const station = toStation(entry);
      return station === null ? [] : [station];
    });
  }

  private async getJson(url: string): Promise<unknown> {
    const response = await this.fetcher(url, {
      headers: { "user-agent": USER_AGENT, accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new RadioBrowserError(`Radio Browser answered HTTP ${response.status}`);
    }
    const body: unknown = await response.json();
    return body;
  }
}
