import { describe, expect, it } from "vitest";
import { isManifestResponse, proxyUrl, rewriteManifest } from "./manifest.js";

const BASE = "https://example.com/live/index.m3u8";

describe("rewriteManifest", () => {
  it("routes relative and absolute segment URIs through the proxy", () => {
    const text = [
      "#EXTM3U",
      "#EXTINF:4.0,",
      "seg1.ts",
      "#EXTINF:4.0,",
      "https://cdn.example.net/seg2.ts",
      "",
    ].join("\n");

    expect(rewriteManifest(text, BASE).split("\n")).toEqual([
      "#EXTM3U",
      "#EXTINF:4.0,",
      proxyUrl("https://example.com/live/seg1.ts"),
      "#EXTINF:4.0,",
      proxyUrl("https://cdn.example.net/seg2.ts"),
      "",
    ]);
  });

  it("resolves parent-directory references against the manifest URL", () => {
    expect(rewriteManifest("../shared/seg.ts", BASE)).toBe(
      proxyUrl("https://example.com/shared/seg.ts"),
    );
  });

  it("rewrites URI attributes inside tags and keeps the rest of the tag", () => {
    expect(rewriteManifest('#EXT-X-KEY:METHOD=AES-128,URI="keys/k.bin"', BASE)).toBe(
      `#EXT-X-KEY:METHOD=AES-128,URI="${proxyUrl("https://example.com/live/keys/k.bin")}"`,
    );
  });

  it("does not throw on references that cannot be parsed", () => {
    expect(rewriteManifest("http://[bad", BASE)).toBe(proxyUrl("http://[bad"));
  });
});

describe("isManifestResponse", () => {
  it("detects manifests by HLS content type, ignoring parameters", () => {
    expect(
      isManifestResponse("https://example.com/x", "application/vnd.apple.mpegurl; charset=utf-8"),
    ).toBe(true);
  });

  it("detects manifests by the .m3u8 path when the content type is generic", () => {
    expect(isManifestResponse("https://example.com/live/index.m3u8", "text/plain")).toBe(true);
  });

  it("treats audio streams as non-manifests", () => {
    expect(isManifestResponse("https://example.com/stream.mp3", "audio/mpeg")).toBe(false);
  });
});
