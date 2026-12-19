import { readFileSync } from "node:fs";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import { openDatabase } from "../db.js";
import { safeFetch } from "../net-guard.js";

vi.mock("../net-guard.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../net-guard.js")>();
  return { ...actual, safeFetch: vi.fn(actual.safeFetch) };
});

type FetchResult = Awaited<ReturnType<typeof safeFetch>>;

function fixture(name: string): string {
  return readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");
}

function multipartBody(filename: string, content: string) {
  const boundary = "----localiptvtestboundary";
  const payload = [
    `--${boundary}`,
    `Content-Disposition: form-data; name="file"; filename="${filename}"`,
    "Content-Type: audio/x-mpegurl",
    "",
    content,
    `--${boundary}--`,
    "",
  ].join("\r\n");

  return {
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
    payload,
  };
}

describe("playlist API", () => {
  let app: FastifyInstance;

  beforeEach(() => {
    app = buildApp(openDatabase(":memory:"));
  });

  afterEach(async () => {
    await app.close();
  });

  it("imports an uploaded file and splits radio from TV", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/playlists/import-file",
      ...multipartBody("mixed.m3u", fixture("mixed.m3u")),
    });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      imported: 4,
      skipped: 0,
      playlist: { name: "mixed", source: "file:mixed", radioCount: 2, tvCount: 2 },
    });
  });

  it("applies a sectionMode query parameter to the upload", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/playlists/import-file?sectionMode=radio",
      ...multipartBody("mixed.m3u", fixture("mixed.m3u")),
    });

    expect(res.statusCode).toBe(201);
    expect(res.json().playlist).toMatchObject({ sectionMode: "radio", radioCount: 4, tvCount: 0 });
  });

  it("returns 422 for an empty playlist file", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/playlists/import-file",
      ...multipartBody("empty.m3u", fixture("empty.m3u")),
    });

    expect(res.statusCode).toBe(422);
  });

  it("rejects an invalid sectionMode value", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/playlists/import-file?sectionMode=podcast",
      ...multipartBody("mixed.m3u", fixture("mixed.m3u")),
    });

    expect(res.statusCode).toBe(400);
  });

  it("imports a playlist from a URL", async () => {
    vi.mocked(safeFetch).mockResolvedValueOnce(
      new Response(fixture("valid.m3u"), { status: 200 }) as unknown as FetchResult,
    );

    const res = await app.inject({
      method: "POST",
      url: "/api/playlists/import-url",
      payload: { url: "https://example.com/list.m3u", name: "Remote" },
    });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      imported: 2,
      playlist: { name: "Remote", source: "https://example.com/list.m3u" },
    });
  });

  it("refuses URL imports that point at private addresses", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/playlists/import-url",
      payload: { url: "http://127.0.0.1:8080/list.m3u" },
    });

    expect(res.statusCode).toBe(400);
  });

  it("rejects URL imports with a non-http scheme at the schema level", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/playlists/import-url",
      payload: { url: "file:///etc/passwd" },
    });

    expect(res.statusCode).toBe(400);
  });

  it("lists imported playlists", async () => {
    await app.inject({
      method: "POST",
      url: "/api/playlists/import-file",
      ...multipartBody("valid.m3u", fixture("valid.m3u")),
    });

    const res = await app.inject({ method: "GET", url: "/api/playlists" });
    expect(res.json().items).toHaveLength(1);
  });
});
