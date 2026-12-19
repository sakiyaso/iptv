import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import type { FastifyInstance, FastifyReply } from "fastify";
import { isManifestResponse, rewriteManifest } from "../manifest.js";
import { safeFetch, UnsafeUrlError, type SafeResponse } from "../net-guard.js";

/** Limits how long the upstream server may take to send its response headers. */
const CONNECT_TIMEOUT_MS = 10_000;
const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;

class ManifestTooLargeError extends Error {}

interface ProxyQuery {
  url: string;
}

const proxyQuerySchema = {
  type: "object",
  additionalProperties: false,
  required: ["url"],
  properties: {
    url: { type: "string", minLength: 1, maxLength: 2048, pattern: "^https?://\\S+$" },
  },
} as const;

async function readManifest(response: SafeResponse): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_MANIFEST_BYTES) {
    throw new ManifestTooLargeError("The playlist manifest is too large");
  }
  if (response.body === null) {
    return "";
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    total += value.byteLength;
    if (total > MAX_MANIFEST_BYTES) {
      await reader.cancel();
      throw new ManifestTooLargeError("The playlist manifest is too large");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function sendError(reply: FastifyReply, status: number, message: string): FastifyReply {
  return reply.code(status).send({ error: message });
}

/**
 * Fallback proxy for streams that fail on direct playback. Manifests are rewritten so their
 * segments also come through here. Other responses are streamed without buffering.
 */
export function registerProxyRoutes(app: FastifyInstance): void {
  app.get<{ Querystring: ProxyQuery }>(
    "/api/proxy",
    { schema: { querystring: proxyQuerySchema } },
    async (request, reply) => {
      const target = request.query.url;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), CONNECT_TIMEOUT_MS);
      // Stop the upstream request when the client disconnects.
      reply.raw.on("close", () => controller.abort());

      let upstream: SafeResponse;
      try {
        upstream = await safeFetch(target, controller.signal);
      } catch (error) {
        clearTimeout(timer);
        if (error instanceof UnsafeUrlError) {
          return sendError(reply, 400, error.message);
        }
        return sendError(reply, 502, "The stream could not be reached");
      }

      if (!upstream.ok) {
        clearTimeout(timer);
        await upstream.body?.cancel();
        return sendError(reply, 502, `The stream answered HTTP ${upstream.status}`);
      }

      const contentType = upstream.headers.get("content-type") ?? "";
      reply.header("cache-control", "no-store");
      reply.header("x-content-type-options", "nosniff");

      if (isManifestResponse(target, contentType)) {
        try {
          const text = await readManifest(upstream);
          // Relative references resolve against the final URL, which differs after redirects.
          const baseUrl = upstream.url !== "" ? upstream.url : target;
          return reply.type("application/vnd.apple.mpegurl").send(rewriteManifest(text, baseUrl));
        } catch (error) {
          if (error instanceof ManifestTooLargeError) {
            return sendError(reply, 413, error.message);
          }
          return sendError(reply, 502, "The playlist manifest could not be read");
        } finally {
          clearTimeout(timer);
        }
      }

      // The connect timeout only covers headers. Live streams can run indefinitely.
      clearTimeout(timer);
      if (upstream.body === null) {
        return reply.type(contentType || "application/octet-stream").send("");
      }
      return reply
        .type(contentType || "application/octet-stream")
        .send(Readable.fromWeb(upstream.body as unknown as NodeReadableStream));
    },
  );
}
