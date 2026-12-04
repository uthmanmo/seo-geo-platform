import { loadEnv } from "@seo-geo/core";
import { startWorker } from "./worker.js";

const env = loadEnv();
const worker = await startWorker({ connectionString: env.DATABASE_URL });
process.stdout.write("worker started\n");

let stopping = false;
async function shutdown(): Promise<void> {
  if (stopping) return;
  stopping = true;
  await worker.stop();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
