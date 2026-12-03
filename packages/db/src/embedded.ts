import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import type { ClientConfig } from "pg";

/**
 * Embedded PostgreSQL is for local development speed only. The CI service container
 * (same major version, see ADR-002) is the authority for RLS and database behavior.
 */

// Same flags as the CI service container (POSTGRES_INITDB_ARGS in .github/workflows/ci.yml),
// so both clusters use UTF8 and the same ICU Arabic collation by default.
export const INITDB_FLAGS = [
  "--encoding=UTF8",
  "--locale=C.UTF-8",
  "--locale-provider=icu",
  "--icu-locale=ar",
];

export async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr !== null ? addr.port : 0;
      srv.close(() => {
        resolve(port);
      });
    });
  });
}

export interface EmbeddedOptions {
  dataDir: string;
  /** 0 or undefined picks a free port. */
  port?: number;
  /** Keep the data directory after stop (db:dev). Default false. */
  persistent?: boolean;
  /** Superuser password. Local loopback only. Random if omitted. */
  password?: string;
  /** Database to create after start (besides "postgres"). */
  database?: string;
}

export interface EmbeddedHandle {
  port: number;
  adminConfig: Required<Pick<ClientConfig, "host" | "port" | "user" | "password" | "database">>;
  url: string;
  stop(): Promise<void>;
}

export async function startEmbeddedPostgres(options: EmbeddedOptions): Promise<EmbeddedHandle> {
  const port = options.port !== undefined && options.port > 0 ? options.port : await freePort();
  const password = options.password ?? `local-${Math.random().toString(36).slice(2)}`;
  const persistent = options.persistent ?? false;
  const quiet = process.env.DB_DEBUG === undefined;
  const ep = new EmbeddedPostgres({
    databaseDir: options.dataDir,
    user: "postgres",
    password,
    port,
    persistent,
    initdbFlags: INITDB_FLAGS,
    onLog: quiet
      ? () => undefined
      : (m: unknown) => {
          console.log(m);
        },
    onError: quiet
      ? () => undefined
      : (m: unknown) => {
          console.error(m);
        },
  });
  if (!existsSync(join(options.dataDir, "PG_VERSION"))) await ep.initialise();
  await ep.start();
  const database = options.database ?? "postgres";
  if (database !== "postgres") {
    try {
      await ep.createDatabase(database);
    } catch (e) {
      if (!/already exists/i.test((e as Error).message)) throw e;
    }
  }
  return {
    port,
    adminConfig: { host: "127.0.0.1", port, user: "postgres", password, database: "postgres" },
    url: `postgres://postgres:${password}@127.0.0.1:${String(port)}/${database}`,
    stop: () => ep.stop(),
  };
}
