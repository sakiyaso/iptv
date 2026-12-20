import Fastify, { type FastifyInstance } from "fastify";
import type { Db } from "./db.js";
import { IptvOrgCatalog } from "./iptv-org.js";
import { RadioBrowserClient } from "./radio-browser.js";
import { registerCatalogRoutes } from "./routes/catalog.js";
import { registerChannelRoutes } from "./routes/channels.js";
import { registerLibraryRoutes } from "./routes/library.js";
import { registerPlaylistRoutes } from "./routes/playlists.js";
import { registerProxyRoutes } from "./routes/proxy.js";
import { registerRadioRoutes } from "./routes/radio.js";
import { registerTestStreamRoutes } from "./routes/test-stream.js";

export interface AppOptions {
  radioClient?: RadioBrowserClient;
  movieCatalog?: IptvOrgCatalog;
}

export function buildApp(db: Db, options: AppOptions = {}): FastifyInstance {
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
  registerChannelRoutes(app, db);
  registerRadioRoutes(app, options.radioClient ?? new RadioBrowserClient());
  registerCatalogRoutes(app, options.movieCatalog ?? new IptvOrgCatalog());
  registerProxyRoutes(app);
  registerTestStreamRoutes(app);

  return app;
}
