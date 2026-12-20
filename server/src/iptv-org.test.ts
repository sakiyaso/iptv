import { describe, expect, it } from "vitest";
import { CatalogError, IptvOrgCatalog, type FetchLike } from "./iptv-org.js";

const CHANNELS = [
  {
    id: "films.one",
    name: "Films One",
    country: "US",
    categories: ["movies"],
    is_nsfw: false,
    closed: null,
  },
  {
    id: "films.closed",
    name: "Old Films",
    country: "US",
    categories: ["movies"],
    is_nsfw: false,
    closed: "2020-01-01",
  },
  {
    id: "adult.x",
    name: "Adult",
    country: "US",
    categories: ["movies"],
    is_nsfw: true,
    closed: null,
  },
  {
    id: "news.de",
    name: "News DE",
    country: "de",
    categories: ["news"],
    is_nsfw: false,
    closed: null,
  },
];

const STREAMS = [
  {
    channel: "films.one",
    title: "Night Classic",
    url: "https://cdn.example.com/night.m3u8",
    quality: "720p",
    user_agent: null,
    referrer: null,
  },
  {
    channel: "films.one",
    title: "Night Classic",
    url: "https://cdn.example.com/night.m3u8",
    quality: "720p",
    user_agent: null,
    referrer: null,
  },
  {
    channel: "films.one",
    title: "Needs a header",
    url: "https://cdn.example.com/header.m3u8",
    quality: null,
    user_agent: "custom-agent",
    referrer: null,
  },
  {
    channel: "films.one",
    title: "Local file",
    url: "file:///etc/passwd",
    quality: null,
    user_agent: null,
    referrer: null,
  },
  {
    channel: "films.closed",
    title: "Gone",
    url: "https://cdn.example.com/gone.m3u8",
    quality: null,
    user_agent: null,
    referrer: null,
  },
  {
    channel: "adult.x",
    title: "Adult stream",
    url: "https://cdn.example.com/adult.m3u8",
    quality: null,
    user_agent: null,
    referrer: null,
  },
  {
    channel: "news.de",
    title: "Nachrichten",
    url: "https://cdn.example.com/news.m3u8",
    quality: "480p",
    user_agent: null,
    referrer: null,
  },
  {
    channel: null,
    title: "Orphan",
    url: "https://cdn.example.com/orphan.m3u8",
    quality: null,
    user_agent: null,
    referrer: null,
  },
  {
    channel: "films.one",
    title: "",
    url: "https://cdn.example.com/second.m3u8",
    quality: null,
    user_agent: null,
    referrer: null,
  },
];

const FILES: Record<string, unknown> = {
  "channels.json": CHANNELS,
  "streams.json": STREAMS,
};

function fakeFetch(counter: { calls: number }, status = 200): FetchLike {
  return (input) => {
    counter.calls += 1;
    const file = String(input).split("/").pop() ?? "";
    return Promise.resolve(
      new Response(JSON.stringify(FILES[file] ?? {}), {
        status,
        headers: { "content-type": "application/json" },
      }),
    );
  };
}

describe("IptvOrgCatalog", () => {
  it("keeps only open, non-adult, header-free, http(s) streams with a known channel", async () => {
    const catalog = new IptvOrgCatalog(fakeFetch({ calls: 0 }));

    const items = await catalog.search({ category: "movies", limit: 50 });

    expect(items.map((item) => item.title)).toEqual(["Night Classic", "Films One"]);
    expect(items[0]?.kind).toBe("tv");
    expect(items[0]?.streamUrl).toBe("https://cdn.example.com/night.m3u8");
  });

  it("filters by category and country code", async () => {
    const catalog = new IptvOrgCatalog(fakeFetch({ calls: 0 }));

    const items = await catalog.search({ category: "news", country: "DE", limit: 10 });

    expect(items.map((item) => item.title)).toEqual(["Nachrichten"]);
    expect(items[0]?.country).toBe("DE");
  });

  it("matches the title and the channel name case-insensitively", async () => {
    const catalog = new IptvOrgCatalog(fakeFetch({ calls: 0 }));

    const byTitle = await catalog.search({ q: "CLASSIC", category: "movies", limit: 10 });
    const byChannel = await catalog.search({ q: "films one", category: "movies", limit: 10 });

    expect(byTitle).toHaveLength(1);
    expect(byChannel).toHaveLength(2);
  });

  it("stops at the requested limit", async () => {
    const catalog = new IptvOrgCatalog(fakeFetch({ calls: 0 }));

    const items = await catalog.search({ category: "movies", limit: 1 });

    expect(items).toHaveLength(1);
  });

  it("downloads the catalog once and reuses the index", async () => {
    const counter = { calls: 0 };
    const catalog = new IptvOrgCatalog(fakeFetch(counter));

    await catalog.search({ category: "movies", limit: 10 });
    await catalog.search({ category: "news", limit: 10 });

    expect(counter.calls).toBe(2);
  });

  it("throws a CatalogError when the upstream catalog fails", async () => {
    const catalog = new IptvOrgCatalog(fakeFetch({ calls: 0 }, 500));

    await expect(catalog.search({ category: "movies", limit: 10 })).rejects.toBeInstanceOf(
      CatalogError,
    );
  });
});
