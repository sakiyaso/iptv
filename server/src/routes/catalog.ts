import type { FastifyInstance } from "fastify";
import { CatalogError, type IptvOrgCatalog } from "../iptv-org.js";

const DEFAULT_CATEGORY = "movies";
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

interface CatalogSearchQuery {
  q?: string | undefined;
  category?: string | undefined;
  country?: string | undefined;
  limit?: number | undefined;
}

const searchQuerySchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    q: { type: "string", maxLength: 100 },
    category: { type: "string", pattern: "^[A-Za-z0-9-]{1,50}$" },
    country: { type: "string", pattern: "^[A-Za-z]{2}$" },
    limit: { type: "integer", minimum: 1, maximum: MAX_LIMIT },
  },
} as const;

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === "" ? undefined : trimmed;
}

export function registerCatalogRoutes(app: FastifyInstance, catalog: IptvOrgCatalog): void {
  app.get<{ Querystring: CatalogSearchQuery }>(
    "/api/catalog/search",
    { schema: { querystring: searchQuerySchema } },
    async (request, reply) => {
      const category = clean(request.query.category)?.toLowerCase() ?? DEFAULT_CATEGORY;
      const country = clean(request.query.country)?.toUpperCase();

      try {
        return {
          items: await catalog.search({
            q: clean(request.query.q),
            category,
            country,
            limit: request.query.limit ?? DEFAULT_LIMIT,
          }),
        };
      } catch (error) {
        if (error instanceof CatalogError) {
          return reply.code(502).send({ error: error.message });
        }
        throw error;
      }
    },
  );
}
