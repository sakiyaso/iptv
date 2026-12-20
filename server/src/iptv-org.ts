import { createHash } from "node:crypto";
import { isHttpUrl } from "./m3u.js";
import { USER_AGENT } from "./net-guard.js";

export const CATALOG_BASE_URL = "https://iptv-org.github.io/api";

const REQUEST_TIMEOUT_MS = 30_000;
const CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_DOWNLOAD_BYTES = 64 * 1024 * 1024;
const MAX_TITLE_LENGTH = 200;

export type FetchLike = typeof fetch;

export class CatalogError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CatalogError";
  }
}

export interface CatalogSearchParams {
  q?: string | undefined;
  /** Lowercase category id, for example "movies". */
  category: string;
  /** Two-letter country code in upper case, for example "US". */
  country?: string | undefined;
  limit: number;
}

export interface CatalogEntry {
  itemKey: string;
  kind: "tv";
  title: string;
  streamUrl: string;
  logoUrl: null;
  category: string;
  country: string;
  quality: string | null;
}

interface CatalogChannel {
  name: string;
  country: string;
  categories: string[];
  isNsfw: boolean;
  closed: boolean;
}

interface IndexedStream {
  itemKey: string;
  title: string;
  titleLower: string;
  streamUrl: string;
  quality: string | null;
  channel: CatalogChannel;
}

interface CatalogCache {
  streams: IndexedStream[];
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

function parseChannels(body: unknown): Map<string, CatalogChannel> {
  if (!Array.isArray(body)) {
    throw new CatalogError("Unexpected channel list from the iptv-org catalog");
  }

  const channels = new Map<string, CatalogChannel>();
  for (const entry of body) {
    if (!isRecord(entry)) {
      continue;
    }
    const id = pickString(entry.id);
    if (id === null) {
      continue;
    }
    const categories = Array.isArray(entry.categories)
      ? entry.categories.flatMap((category: unknown) => {
          const value = pickString(category);
          return value === null ? [] : [value.toLowerCase()];
        })
      : [];

    channels.set(id, {
      name: pickString(entry.name) ?? id,
      country: (pickString(entry.country) ?? "").toUpperCase(),
      categories,
      isNsfw: entry.is_nsfw === true,
      closed: Boolean(entry.closed),
    });
  }
  return channels;
}

/**
 * Joins streams to their channels and keeps only streams a browser can play directly:
 * http(s) URLs, no custom user agent or referrer, open and non-adult channels, no duplicates.
 */
function buildStreamIndex(channels: Map<string, CatalogChannel>, body: unknown): IndexedStream[] {
  if (!Array.isArray(body)) {
    throw new CatalogError("Unexpected stream list from the iptv-org catalog");
  }

  const seenUrls = new Set<string>();
  const streams: IndexedStream[] = [];
  for (const entry of body) {
    if (!isRecord(entry)) {
      continue;
    }
    const channelId = pickString(entry.channel);
    const channel = channelId === null ? undefined : channels.get(channelId);
    const streamUrl = pickString(entry.url);
    if (channel === undefined || streamUrl === null || !isHttpUrl(streamUrl)) {
      continue;
    }
    if (
      channel.closed ||
      channel.isNsfw ||
      pickString(entry.user_agent) !== null ||
      pickString(entry.referrer) !== null
    ) {
      continue;
    }
    if (seenUrls.has(streamUrl)) {
      continue;
    }
    seenUrls.add(streamUrl);

    const title = (pickString(entry.title) ?? channel.name).slice(0, MAX_TITLE_LENGTH);
    streams.push({
      itemKey: `stream:${createHash("sha256").update(streamUrl).digest("hex").slice(0, 16)}`,
      title,
      titleLower: title.toLowerCase(),
      streamUrl,
      quality: pickString(entry.quality),
      channel,
    });
  }
  return streams;
}

/**
 * Searches the public iptv-org catalog. The catalog is downloaded once, indexed in memory
 * and refreshed after an hour. Concurrent first requests share one download.
 */
export class IptvOrgCatalog {
  private readonly fetcher: FetchLike;
  private readonly clock: () => number;
  private cache: CatalogCache | null = null;
  private loading: Promise<IndexedStream[]> | null = null;

  constructor(
    fetcher: FetchLike = (input, init) => fetch(input, init),
    clock: () => number = Date.now,
  ) {
    this.fetcher = fetcher;
    this.clock = clock;
  }

  async search(params: CatalogSearchParams): Promise<CatalogEntry[]> {
    const streams = await this.load();
    const query = params.q?.toLowerCase();
    const country = params.country?.toUpperCase();

    const results: CatalogEntry[] = [];
    for (const stream of streams) {
      if (!stream.channel.categories.includes(params.category)) {
        continue;
      }
      if (country !== undefined && stream.channel.country !== country) {
        continue;
      }
      if (
        query !== undefined &&
        !stream.titleLower.includes(query) &&
        !stream.channel.name.toLowerCase().includes(query)
      ) {
        continue;
      }
      results.push({
        itemKey: stream.itemKey,
        kind: "tv",
        title: stream.title,
        streamUrl: stream.streamUrl,
        logoUrl: null,
        category: params.category,
        country: stream.channel.country,
        quality: stream.quality,
      });
      if (results.length >= params.limit) {
        break;
      }
    }
    return results;
  }

  private async load(): Promise<IndexedStream[]> {
    const cached = this.cache;
    if (cached !== null && cached.expiresAt > this.clock()) {
      return cached.streams;
    }
    if (this.loading === null) {
      this.loading = this.fetchCatalog().finally(() => {
        this.loading = null;
      });
    }
    return this.loading;
  }

  private async fetchCatalog(): Promise<IndexedStream[]> {
    const [channelBody, streamBody] = await Promise.all([
      this.getJson("channels.json"),
      this.getJson("streams.json"),
    ]);
    const streams = buildStreamIndex(parseChannels(channelBody), streamBody);
    this.cache = { streams, expiresAt: this.clock() + CACHE_TTL_MS };
    return streams;
  }

  private async getJson(file: string): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetcher(`${CATALOG_BASE_URL}/${file}`, {
        headers: { "user-agent": USER_AGENT, accept: "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new CatalogError("Could not reach the iptv-org catalog");
    }

    if (!response.ok) {
      await response.body?.cancel();
      throw new CatalogError(`The iptv-org catalog answered HTTP ${response.status} for ${file}`);
    }

    const text = await response.text();
    if (Buffer.byteLength(text) > MAX_DOWNLOAD_BYTES) {
      throw new CatalogError(`${file} from the iptv-org catalog is too large to index`);
    }

    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new CatalogError(`${file} from the iptv-org catalog is not valid JSON`);
    }
  }
}
