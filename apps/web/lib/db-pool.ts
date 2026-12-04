import pg from "pg";
import { loadEnv } from "@seo-geo/core";

let pool: pg.Pool | undefined;

/**
 * The one connection pool of the web process, built lazily so a build or prerender never opens the
 * database. Auth, workspaces, credits and rate limits share it instead of holding a pool each.
 */
export function getPool(): pg.Pool {
  pool ??= new pg.Pool({ connectionString: loadEnv().DATABASE_URL, max: 10 });
  return pool;
}
