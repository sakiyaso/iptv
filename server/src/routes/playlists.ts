import { basename } from "node:path";
import multipart, { type MultipartFile } from "@fastify/multipart";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Db } from "../db.js";
import { safeFetch, UnsafeUrlError, type SafeResponse } from "../net-guard.js";
import {
  EmptyPlaylistError,
  importPlaylist,
  listPlaylists,
  type SectionMode,
} from "../playlists.js";

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;
const TOO_LARGE_MESSAGE = "Playlists larger than 20 MB are not accepted";

class PayloadTooLargeError extends Error {}

class DownloadError extends Error {}

interface ImportUrlBody {
  url: string;
  name?: string;
  sectionMode?: SectionMode;
}

interface ImportQuery {
  sectionMode?: SectionMode;
}

const sectionModeProperty = { type: "string", enum: ["auto", "tv", "radio"] } as const;

const importUrlSchema = {
  type: "object",
  additionalProperties: false,
  required: ["url"],
  properties: {
    url: { type: "string", minLength: 1, maxLength: 2048, pattern: "^https?://\\S+$" },
    name: { type: "string", minLength: 1, maxLength: 120 },
    sectionMode: sectionModeProperty,
  },
} as const;

const sectionQuerySchema = {
  type: "object",
  additionalProperties: false,
  properties: { sectionMode: sectionModeProperty },
} as const;

function nameFromUrl(url: string): string {
  return new URL(url).hostname || "Imported playlist";
}

function nameFromFilename(filename: string): string {
  const base = basename(filename)
    .replace(/\.(m3u8?|txt)$/i, "")
    .trim();
  return base.slice(0, 120) || "Imported playlist";
}

async function readLimitedText(response: SafeResponse, maxBytes: number): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new PayloadTooLargeError(TOO_LARGE_MESSAGE);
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
    if (total > maxBytes) {
      await reader.cancel();
      throw new PayloadTooLargeError(TOO_LARGE_MESSAGE);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function downloadPlaylist(url: string): Promise<string> {
  let response: SafeResponse;
  try {
    response = await safeFetch(url, AbortSignal.timeout(FETCH_TIMEOUT_MS));
  } catch (error) {
    if (error instanceof UnsafeUrlError) {
      throw error;
    }
    throw new DownloadError("Could not download the playlist, or its address is not allowed");
  }

  if (!response.ok) {
    await response.body?.cancel();
    throw new DownloadError(`The playlist server answered HTTP ${response.status}`);
  }

  try {
    return await readLimitedText(response, MAX_IMPORT_BYTES);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      throw error;
    }
    throw new DownloadError("Could not read the playlist response");
  }
}

async function readUploadedText(file: MultipartFile): Promise<string> {
  try {
    const buffer = await file.toBuffer();
    if (file.file.truncated) {
      throw new PayloadTooLargeError(TOO_LARGE_MESSAGE);
    }
    return buffer.toString("utf8");
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      throw error;
    }
    if ((error as { code?: unknown }).code === "FST_REQ_FILE_TOO_LARGE") {
      throw new PayloadTooLargeError(TOO_LARGE_MESSAGE);
    }
    throw error;
  }
}

function sendImportFailure(reply: FastifyReply, error: unknown): FastifyReply {
  if (error instanceof UnsafeUrlError) {
    return reply.code(400).send({ error: error.message });
  }
  if (error instanceof PayloadTooLargeError) {
    return reply.code(413).send({ error: error.message });
  }
  if (error instanceof DownloadError) {
    return reply.code(502).send({ error: error.message });
  }
  if (error instanceof EmptyPlaylistError) {
    return reply.code(422).send({ error: error.message });
  }
  throw error;
}

export function registerPlaylistRoutes(app: FastifyInstance, db: Db): void {
  app.get("/api/playlists", () => ({ items: listPlaylists(db) }));

  app.post<{ Body: ImportUrlBody }>(
    "/api/playlists/import-url",
    { schema: { body: importUrlSchema } },
    async (request, reply) => {
      const { url, name, sectionMode = "auto" } = request.body;
      try {
        const text = await downloadPlaylist(url);
        const result = importPlaylist(
          db,
          { name: name ?? nameFromUrl(url), source: url, sectionMode, text },
          new Date().toISOString(),
        );
        return reply.code(201).send(result);
      } catch (error) {
        return sendImportFailure(reply, error);
      }
    },
  );

  app.register(async (scope) => {
    await scope.register(multipart, {
      limits: { fileSize: MAX_IMPORT_BYTES, files: 1 },
    });

    scope.post<{ Querystring: ImportQuery }>(
      "/api/playlists/import-file",
      {
        bodyLimit: MAX_IMPORT_BYTES + 1024 * 1024,
        schema: { querystring: sectionQuerySchema },
      },
      async (request, reply) => {
        if (!request.isMultipart()) {
          return reply.code(415).send({ error: "Send the playlist as multipart/form-data" });
        }

        const file = await request.file();
        if (file === undefined) {
          return reply.code(400).send({ error: "Upload a playlist file" });
        }

        try {
          const text = await readUploadedText(file);
          const name = nameFromFilename(file.filename);
          const result = importPlaylist(
            db,
            {
              name,
              source: `file:${name}`,
              sectionMode: request.query.sectionMode ?? "auto",
              text,
            },
            new Date().toISOString(),
          );
          return reply.code(201).send(result);
        } catch (error) {
          return sendImportFailure(reply, error);
        }
      },
    );
  });
}
