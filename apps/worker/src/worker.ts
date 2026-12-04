import pg from "pg";
import { Ledger } from "@seo-geo/credits";
import { createBoss, registerWorkers, type ConnectionConfig } from "@seo-geo/jobs";

export interface RunningWorker {
  stop(): Promise<void>;
}

/** Starts the job worker with the runtime database role. It never installs or migrates a schema. */
export async function startWorker(connection: ConnectionConfig): Promise<RunningWorker> {
  const pool = new pg.Pool({ ...connection, max: 4 });
  const boss = createBoss(connection);
  boss.on("error", () => undefined);
  try {
    await boss.start();
    await registerWorkers(boss, { ledger: new Ledger({ pool }) });
  } catch (error) {
    await boss.stop({ graceful: false, close: true }).catch(() => undefined);
    await pool.end();
    throw error;
  }
  return {
    async stop() {
      await boss.stop({ graceful: true, close: true });
      await pool.end();
    },
  };
}
