import type { FastifyInstance } from "fastify";
import type { Db } from "../db.js";
import {
  clearHistory,
  listFavourites,
  listHistory,
  recordPlay,
  toggleFavourite,
  type MediaItem,
} from "../library.js";

const mediaItemSchema = {
  type: "object",
  additionalProperties: false,
  required: ["itemKey", "kind", "title", "streamUrl"],
  properties: {
    itemKey: { type: "string", minLength: 1, maxLength: 300 },
    kind: { type: "string", enum: ["radio", "tv"] },
    title: { type: "string", minLength: 1, maxLength: 300 },
    streamUrl: { type: "string", minLength: 1, maxLength: 2048, pattern: "^https?://\\S+$" },
    logoUrl: {
      type: ["string", "null"],
      maxLength: 2048,
      pattern: "^https?://\\S+$",
    },
  },
} as const;

export function registerLibraryRoutes(app: FastifyInstance, db: Db): void {
  app.get("/api/favourites", () => ({ items: listFavourites(db) }));

  app.post<{ Body: MediaItem }>(
    "/api/favourites/toggle",
    { schema: { body: mediaItemSchema } },
    (request) => ({
      favourite: toggleFavourite(db, request.body, new Date().toISOString()),
    }),
  );

  app.get("/api/history", () => ({ items: listHistory(db) }));

  app.post<{ Body: MediaItem }>(
    "/api/history",
    { schema: { body: mediaItemSchema } },
    (request, reply) => {
      recordPlay(db, request.body, new Date().toISOString());
      reply.code(201).send({ ok: true });
    },
  );

  app.delete("/api/history", (_request, reply) => {
    clearHistory(db);
    reply.code(204).send();
  });
}
