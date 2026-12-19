import { buildApp } from "./app.js";

const HOST = "127.0.0.1";
const rawPort = process.env.PORT ?? "3001";
const port = Number(rawPort);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Invalid PORT: ${rawPort}`);
  process.exit(1);
}

const app = buildApp();

try {
  await app.listen({ host: HOST, port });
  console.log(`API listening on http://${HOST}:${port}`);
} catch (err) {
  console.error("Failed to start API server:", err);
  process.exit(1);
}
