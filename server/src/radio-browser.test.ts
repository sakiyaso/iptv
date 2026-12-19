import { describe, expect, it } from "vitest";
import {
  FALLBACK_SERVERS,
  RadioBrowserClient,
  RadioBrowserError,
  type FetchLike,
} from "./radio-browser.js";

const DISCOVERY_HOST = "all.api.radio-browser.info";
const SEARCH_PATH = "/json/stations/search";

interface RecordedCall {
  url: URL;
  userAgent: string | null;
}

const working = {
  stationuuid: "u1",
  name: "Jazz FM",
  url_resolved: "https://example.com/jazz.mp3",
  url: "https://example.com/jazz.pls",
  favicon: "https://example.com/logo.png",
  country: "Netherlands",
  tags: "jazz, smooth",
  codec: "MP3",
  bitrate: 128,
  lastcheckok: 1,
};

const broken = { ...working, stationuuid: "u2", name: "Dead FM", lastcheckok: 0 };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function fakeFetch(handler: (url: URL) => Response, calls: RecordedCall[]): FetchLike {
  const fake = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const userAgent = new Headers(init?.headers).get("user-agent");
    calls.push({ url, userAgent });
    return handler(url);
  };
  return fake as unknown as FetchLike;
}

describe("RadioBrowserClient.search", () => {
  it("searches a discovered server and keeps only working stations", async () => {
    const calls: RecordedCall[] = [];
    const client = new RadioBrowserClient(
      fakeFetch((url) => {
        if (url.hostname === DISCOVERY_HOST) {
          return json([{ name: "de1.api.radio-browser.info" }]);
        }
        return json([working, broken]);
      }, calls),
    );

    const stations = await client.search({ name: "jazz", limit: 30 });

    expect(stations).toEqual([
      {
        stationuuid: "u1",
        name: "Jazz FM",
        streamUrl: "https://example.com/jazz.mp3",
        logoUrl: "https://example.com/logo.png",
        country: "Netherlands",
        tags: ["jazz", "smooth"],
        codec: "MP3",
        bitrate: 128,
      },
    ]);

    const search = calls.find((call) => call.url.pathname === SEARCH_PATH);
    expect(search?.url.hostname).toBe("de1.api.radio-browser.info");
    expect(search?.url.searchParams.get("name")).toBe("jazz");
    expect(search?.url.searchParams.get("hidebroken")).toBe("true");
    expect(search?.url.searchParams.get("limit")).toBe("30");
    expect(calls.every((call) => call.userAgent === "LocalIPTV/0.1")).toBe(true);
  });

  it("falls back to built-in servers when discovery fails", async () => {
    const calls: RecordedCall[] = [];
    const client = new RadioBrowserClient(
      fakeFetch((url) => {
        if (url.hostname === DISCOVERY_HOST) {
          throw new TypeError("fetch failed");
        }
        return json([working]);
      }, calls),
    );

    await client.search({ tag: "jazz", limit: 10 });

    const search = calls.find((call) => call.url.pathname === SEARCH_PATH);
    expect(search?.url.origin).toBe(new URL(FALLBACK_SERVERS[0] ?? "").origin);
  });

  it("moves on to the next server when one fails", async () => {
    const client = new RadioBrowserClient(
      fakeFetch((url) => {
        if (url.hostname === DISCOVERY_HOST) {
          return json([
            { name: "de1.api.radio-browser.info" },
            { name: "fr1.api.radio-browser.info" },
          ]);
        }
        if (url.hostname === "de1.api.radio-browser.info") {
          throw new TypeError("fetch failed");
        }
        return json([working]);
      }, []),
    );

    const stations = await client.search({ country: "Netherlands", limit: 5 });

    expect(stations).toHaveLength(1);
  });

  it("throws RadioBrowserError when every server fails", async () => {
    const client = new RadioBrowserClient(
      fakeFetch((url) => {
        if (url.hostname === DISCOVERY_HOST) {
          return json([{ name: "de1.api.radio-browser.info" }]);
        }
        return json({ error: "down" }, 500);
      }, []),
    );

    await expect(client.search({ name: "x", limit: 5 })).rejects.toThrow(RadioBrowserError);
  });

  it("caches discovered servers until the TTL expires", async () => {
    const calls: RecordedCall[] = [];
    let now = 0;
    const client = new RadioBrowserClient(
      fakeFetch((url) => {
        if (url.hostname === DISCOVERY_HOST) {
          return json([{ name: "de1.api.radio-browser.info" }]);
        }
        return json([working]);
      }, calls),
      () => now,
    );

    const discoveryCount = (): number =>
      calls.filter((call) => call.url.hostname === DISCOVERY_HOST).length;

    await client.search({ name: "a", limit: 5 });
    await client.search({ name: "b", limit: 5 });
    expect(discoveryCount()).toBe(1);

    now += 11 * 60 * 1000;
    await client.search({ name: "c", limit: 5 });
    expect(discoveryCount()).toBe(2);
  });
});
