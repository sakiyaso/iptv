import type { FastifyInstance } from "fastify";
import {
  RadioBrowserError,
  type RadioBrowserClient,
  type RadioSearchParams,
} from "../radio-browser.js";

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 100;

interface RadioSearchQuery {
  name?: string;
  country?: string;
  tag?: string;
  limit?: number;
}

const searchQuerySchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    name: { type: "string", maxLength: 100 },
    country: { type: "string", maxLength: 100 },
    tag: { type: "string", maxLength: 100 },
    limit: { type: "integer", minimum: 1, maximum: MAX_LIMIT },
  },
} as const;

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === "" ? undefined : trimmed;
}

export function registerRadioRoutes(app: FastifyInstance, client: RadioBrowserClient): void {
  app.get<{ Querystring: RadioSearchQuery }>(
    "/api/radio/search",
    { schema: { querystring: searchQuerySchema } },
    async (request, reply) => {
      const params: RadioSearchParams = {
        name: clean(request.query.name),
        country: clean(request.query.country),
        tag: clean(request.query.tag),
        limit: request.query.limit ?? DEFAULT_LIMIT,
      };

      if (params.name === undefined && params.country === undefined && params.tag === undefined) {
        return reply.code(400).send({ error: "Provide a name, country or tag to search for" });
      }

      try {
        return { items: await client.search(params) };
      } catch (error) {
        if (error instanceof RadioBrowserError) {
          return reply.code(502).send({ error: error.message });
        }
        throw error;
      }
    },
  );
}
