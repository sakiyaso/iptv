export const PROXY_PATH = "/api/proxy";

const MANIFEST_CONTENT_TYPES = new Set([
  "application/vnd.apple.mpegurl",
  "application/x-mpegurl",
  "audio/mpegurl",
  "audio/x-mpegurl",
]);

const URI_ATTRIBUTE = /URI="([^"]*)"/g;

/** Builds the local proxy URL for an absolute stream or segment URL. */
export function proxyUrl(target: string): string {
  return `${PROXY_PATH}?url=${encodeURIComponent(target)}`;
}

/** True when the response is an HLS manifest, judged by content type first and then by the .m3u8 path. */
export function isManifestResponse(url: string, contentType: string): boolean {
  const mediaType = (contentType.split(";")[0] ?? "").trim().toLowerCase();
  if (MANIFEST_CONTENT_TYPES.has(mediaType)) {
    return true;
  }
  return new URL(url).pathname.toLowerCase().endsWith(".m3u8");
}

function proxyReference(reference: string, baseUrl: string): string {
  try {
    return proxyUrl(new URL(reference, baseUrl).toString());
  } catch {
    // The proxy rejects the raw value with a 400, so nothing unsafe is fetched.
    return proxyUrl(reference);
  }
}

/**
 * Rewrites every segment, variant and key URI in an HLS manifest so that it goes through
 * the stream proxy. Relative references resolve against baseUrl, the final manifest URL.
 */
export function rewriteManifest(text: string, baseUrl: string): string {
  return text
    .split(/\r?\n/)
    .map((rawLine) => {
      const line = rawLine.trim();
      if (line === "") {
        return "";
      }
      if (line.startsWith("#")) {
        return line.replace(
          URI_ATTRIBUTE,
          (_match, uri: string) => `URI="${proxyReference(uri, baseUrl)}"`,
        );
      }
      return proxyReference(line, baseUrl);
    })
    .join("\n");
}
