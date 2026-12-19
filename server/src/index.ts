import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "./app.js";
import { openDatabase } from "./db.js";

const HOST = "127.0.0.1";
const rawPort = process.env.PORT ?? "3001";
const port = Number(rawPort);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid PORT: ${rawPort}`);
  process.exit(1);
}

const dbPath =
  process.env.DB_PATH ?? fileURLToPath(new URL("../data/iptv.sqlite", import.meta.url));

try {
  mkdirSync(dirname(dbPath), { recursive: true });
  const app = buildApp(openDatabase(dbPath));
  await app.listen({ host: HOST, port });
  console.log(`API listening on http://${HOST}:${port} (database: ${dbPath})`);
} catch (err) {
  console.error("Failed to start API server:", err);
  process.exit(1);
}
