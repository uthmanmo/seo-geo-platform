import { resolve } from "node:path";
import { startEmbeddedPostgres } from "./embedded.js";

// pnpm db:dev: start a persistent embedded PostgreSQL for local development.
// Data lives in ./tmp/pgdata (git-ignored). Stop with Ctrl-C.
const dataDir = process.env.DB_DEV_DATA_DIR ?? resolve(import.meta.dirname, "../../../tmp/pgdata");
const port = Number(process.env.DB_DEV_PORT ?? "54320");

const handle = await startEmbeddedPostgres({
  dataDir,
  port,
  persistent: true,
  password: "dev",
  database: "seo_geo_dev",
});
console.log(`DATABASE_URL=${handle.url}`);
console.log(
  "embedded postgres ready (development only, loopback, superuser: never use it from the app). Ctrl-C to stop.",
);

let stopping = false;
const shutdown = (): void => {
  if (stopping) return;
  stopping = true;
  handle
    .stop()
    .then(() => process.exit(0))
    .catch((e: unknown) => {
      console.error(e);
      process.exit(1);
    });
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
setInterval(() => undefined, 1 << 30);
