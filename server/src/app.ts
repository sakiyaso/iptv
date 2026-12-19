import Fastify, { type FastifyInstance } from "fastify";
import type { Db } from "./db.js";
import { registerLibraryRoutes } from "./routes/library.js";
import { registerPlaylistRoutes } from "./routes/playlists.js";

export function buildApp(db: Db): FastifyInstance {
  const app = Fastify({
    logger: false,
    bodyLimit: 1024 * 1024,
    ajv: { customOptions: { removeAdditional: false } },
  });

  app.addHook("onClose", () => {
    db.close();
  });

  app.get("/api/health", () => ({ status: "ok" }));
  registerLibraryRoutes(app, db);
  registerPlaylistRoutes(app, db);

  return app;
}
