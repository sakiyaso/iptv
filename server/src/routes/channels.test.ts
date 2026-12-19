import { readFileSync } from "node:fs";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.js";
import { openDatabase, type Db } from "../db.js";
import { importPlaylist } from "../playlists.js";

function fixture(name: string): string {
  return readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");
}

describe("GET /api/channels", () => {
  let db: Db;
  let app: FastifyInstance;

  beforeEach(() => {
    db = openDatabase(":memory:");
    importPlaylist(
      db,
      { name: "Mixed", source: "file:mixed.m3u", sectionMode: "auto", text: fixture("mixed.m3u") },
      "2026-01-01T00:00:00.000Z",
    );
    app = buildApp(db);
  });

  afterEach(async () => {
    await app.close();
  });

  it("lists every channel and station by default", async () => {
    const res = await app.inject({ method: "GET", url: "/api/channels" });

    expect(res.statusCode).toBe(200);
    expect(res.json().items).toHaveLength(4);
  });

  it("filters by kind", async () => {
    const res = await app.inject({ method: "GET", url: "/api/channels?kind=radio" });

    expect(res.json().items.map((item: { title: string }) => item.title)).toEqual([
      "Jazz FM",
      "Radio One",
    ]);
  });

  it("searches titles and treats LIKE wildcards literally", async () => {
    const news = await app.inject({ method: "GET", url: "/api/channels?q=news" });
    expect(news.json().items).toHaveLength(1);

    const wildcard = await app.inject({ method: "GET", url: "/api/channels?q=%25" });
    expect(wildcard.json().items).toHaveLength(0);
  });

  it("rejects an unknown kind and a limit outside range", async () => {
    const badKind = await app.inject({ method: "GET", url: "/api/channels?kind=podcast" });
    const badLimit = await app.inject({ method: "GET", url: "/api/channels?limit=0" });

    expect(badKind.statusCode).toBe(400);
    expect(badLimit.statusCode).toBe(400);
  });
});
