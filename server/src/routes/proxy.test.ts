import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import { openDatabase } from "../db.js";
import { proxyUrl } from "../manifest.js";
import { safeFetch } from "../net-guard.js";

vi.mock("../net-guard.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../net-guard.js")>();
  return { ...actual, safeFetch: vi.fn(actual.safeFetch) };
});

type FetchResult = Awaited<ReturnType<typeof safeFetch>>;

const MANIFEST = [
  "#EXTM3U",
  '#EXT-X-KEY:METHOD=AES-128,URI="keys/key.bin"',
  "#EXTINF:4.0,",
  "seg1.ts",
  "#EXTINF:4.0,",
  "https://cdn.example.net/seg2.ts",
  "",
].join("\n");

function proxyPath(target: string): string {
  return `/api/proxy?url=${encodeURIComponent(target)}`;
}

describe("GET /api/proxy", () => {
  let app: FastifyInstance;

  beforeEach(() => {
    app = buildApp(openDatabase(":memory:"));
  });

  afterEach(async () => {
    vi.mocked(safeFetch).mockClear();
    await app.close();
  });

  it("rewrites manifest segments so they also go through the proxy", async () => {
    vi.mocked(safeFetch).mockResolvedValueOnce(
      new Response(MANIFEST, {
        status: 200,
        headers: { "content-type": "application/vnd.apple.mpegurl" },
      }) as unknown as FetchResult,
    );

    const res = await app.inject({
      method: "GET",
      url: proxyPath("https://example.com/live/index.m3u8"),
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("mpegurl");
    expect(res.body).toContain(`URI="${proxyUrl("https://example.com/live/keys/key.bin")}"`);
    expect(res.body).toContain(proxyUrl("https://example.com/live/seg1.ts"));
    expect(res.body).toContain(proxyUrl("https://cdn.example.net/seg2.ts"));
  });

  it("streams non-manifest responses unchanged", async () => {
    vi.mocked(safeFetch).mockResolvedValueOnce(
      new Response("audio-bytes", {
        status: 200,
        headers: { "content-type": "audio/mpeg" },
      }) as unknown as FetchResult,
    );

    const res = await app.inject({
      method: "GET",
      url: proxyPath("https://example.com/stream.mp3"),
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toBe("audio/mpeg");
    expect(res.body).toBe("audio-bytes");
  });

  it("rejects non-http schemes at the schema level", async () => {
    const res = await app.inject({
      method: "GET",
      url: proxyPath("file:///etc/passwd"),
    });

    expect(res.statusCode).toBe(400);
  });

  it("refuses private addresses through the SSRF guard", async () => {
    const res = await app.inject({
      method: "GET",
      url: proxyPath("http://169.254.169.254/latest/meta-data"),
    });

    expect(res.statusCode).toBe(400);
  });

  it("returns 502 when the upstream cannot be reached", async () => {
    vi.mocked(safeFetch).mockRejectedValueOnce(new TypeError("fetch failed"));

    const res = await app.inject({
      method: "GET",
      url: proxyPath("https://example.com/down.m3u8"),
    });

    expect(res.statusCode).toBe(502);
  });

  it("returns 502 when the upstream answers with an error status", async () => {
    vi.mocked(safeFetch).mockResolvedValueOnce(
      new Response("missing", { status: 404 }) as unknown as FetchResult,
    );

    const res = await app.inject({
      method: "GET",
      url: proxyPath("https://example.com/gone.mp3"),
    });

    expect(res.statusCode).toBe(502);
  });
});
