import type { FastifyInstance } from "fastify";
import type { Db } from "../db.js";
import { listChannels } from "../channels.js";

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 200;

interface ChannelQueryString {
  q?: string | undefined;
  kind?: "tv" | "radio" | undefined;
  group?: string | undefined;
  playlistId?: number | undefined;
  limit?: number | undefined;
}

const channelQuerySchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    q: { type: "string", maxLength: 100 },
    kind: { type: "string", enum: ["tv", "radio"] },
    group: { type: "string", maxLength: 200 },
    playlistId: { type: "integer", minimum: 1 },
    limit: { type: "integer", minimum: 1, maximum: MAX_LIMIT },
  },
} as const;

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === "" ? undefined : trimmed;
}

export function registerChannelRoutes(app: FastifyInstance, db: Db): void {
  app.get<{ Querystring: ChannelQueryString }>(
    "/api/channels",
    { schema: { querystring: channelQuerySchema } },
    (request) => {
      const { q, kind, group, playlistId, limit } = request.query;
      return {
        items: listChannels(db, {
          q: clean(q),
          kind,
          group: clean(group),
          playlistId,
          limit: limit ?? DEFAULT_LIMIT,
        }),
      };
    },
  );
}
