import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.js";
import { openDatabase } from "../db.js";
import { IptvOrgCatalog, type FetchLike } from "../iptv-org.js";

const CHANNELS = [
  {
    id: "films.one",
    name: "Films One",
    country: "US",
    categories: ["movies"],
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
    title: "Matinee",
    url: "https://cdn.example.com/matinee.m3u8",
    quality: null,
    user_agent: null,
    referrer: null,
  },
];

function fakeFetch(status = 200): FetchLike {
  return (input) => {
    const file = String(input).split("/").pop() ?? "";
    const body = file === "channels.json" ? CHANNELS : file === "streams.json" ? STREAMS : {};
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
    );
  };
}

describe("GET /api/catalog/search", () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("returns movie streams by default", async () => {
    app = buildApp(openDatabase(":memory:"), { movieCatalog: new IptvOrgCatalog(fakeFetch()) });

    const res = await app.inject({ method: "GET", url: "/api/catalog/search" });

    expect(res.statusCode).toBe(200);
    expect(res.json().items).toHaveLength(2);
  });

  it("applies the title search", async () => {
    app = buildApp(openDatabase(":memory:"), { movieCatalog: new IptvOrgCatalog(fakeFetch()) });

    const res = await app.inject({ method: "GET", url: "/api/catalog/search?q=classic" });

    expect(res.json().items.map((item: { title: string }) => item.title)).toEqual([
      "Night Classic",
    ]);
  });

  it("rejects a malformed country code", async () => {
    app = buildApp(openDatabase(":memory:"), { movieCatalog: new IptvOrgCatalog(fakeFetch()) });

    const res = await app.inject({ method: "GET", url: "/api/catalog/search?country=USA" });

    expect(res.statusCode).toBe(400);
  });

  it("rejects a category with path or query characters", async () => {
    app = buildApp(openDatabase(":memory:"), { movieCatalog: new IptvOrgCatalog(fakeFetch()) });

    const res = await app.inject({
      method: "GET",
      url: `/api/catalog/search?category=${encodeURIComponent("../movies")}`,
    });

    expect(res.statusCode).toBe(400);
  });

  it("returns 502 when the upstream catalog fails", async () => {
    app = buildApp(openDatabase(":memory:"), {
      movieCatalog: new IptvOrgCatalog(fakeFetch(500)),
    });

    const res = await app.inject({ method: "GET", url: "/api/catalog/search" });

    expect(res.statusCode).toBe(502);
    expect(res.json().error).toContain("iptv-org");
  });
});
