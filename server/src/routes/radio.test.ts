import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.js";
import { openDatabase } from "../db.js";
import { RadioBrowserClient, type FetchLike } from "../radio-browser.js";

const working = {
  stationuuid: "u1",
  name: "Jazz FM",
  url_resolved: "https://example.com/jazz.mp3",
  url: "https://example.com/jazz.pls",
  favicon: "",
  country: "Netherlands",
  tags: "jazz",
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

function clientWith(handler: (url: URL) => Response): RadioBrowserClient {
  const fake = (async (input: string): Promise<Response> =>
    handler(new URL(input))) as unknown as FetchLike;
  return new RadioBrowserClient(fake);
}

describe("GET /api/radio/search", () => {
  const apps: FastifyInstance[] = [];

  afterEach(async () => {
    await Promise.all(apps.map((app) => app.close()));
    apps.length = 0;
  });

  function build(client: RadioBrowserClient): FastifyInstance {
    const app = buildApp(openDatabase(":memory:"), { radioClient: client });
    apps.push(app);
    return app;
  }

  it("returns only working stations", async () => {
    const app = build(
      clientWith((url) => (url.pathname === "/json/servers" ? json([]) : json([working, broken]))),
    );

    const res = await app.inject({ method: "GET", url: "/api/radio/search?name=jazz" });

    expect(res.statusCode).toBe(200);
    const items = res.json().items as { stationuuid: string; logoUrl: string | null }[];
    expect(items.map((item) => item.stationuuid)).toEqual(["u1"]);
    expect(items[0]?.logoUrl).toBeNull();
  });

  it("requires at least one filter", async () => {
    const app = build(clientWith(() => json([working])));

    const res = await app.inject({ method: "GET", url: "/api/radio/search?limit=5" });
    expect(res.statusCode).toBe(400);
  });

  it("treats a whitespace-only filter as empty", async () => {
    const app = build(clientWith(() => json([working])));

    const res = await app.inject({ method: "GET", url: "/api/radio/search?name=%20%20" });
    expect(res.statusCode).toBe(400);
  });

  it("rejects a limit outside 1 to 100", async () => {
    const app = build(clientWith(() => json([working])));

    const res = await app.inject({ method: "GET", url: "/api/radio/search?name=jazz&limit=500" });
    expect(res.statusCode).toBe(400);
  });

  it("rejects unknown query parameters", async () => {
    const app = build(clientWith(() => json([working])));

    const res = await app.inject({ method: "GET", url: "/api/radio/search?name=jazz&foo=bar" });
    expect(res.statusCode).toBe(400);
  });

  it("returns 502 when Radio Browser is unavailable", async () => {
    const app = build(clientWith(() => json({ error: "down" }, 500)));

    const res = await app.inject({ method: "GET", url: "/api/radio/search?name=jazz" });
    expect(res.statusCode).toBe(502);
  });
});
