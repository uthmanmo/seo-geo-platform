import pg from "pg";
import { Ledger } from "@seo-geo/credits";
import { loadEnv } from "@seo-geo/core";

let ledger: Ledger | undefined;

/** Process-wide ledger, built lazily so a build or prerender never opens the database. */
export function getLedger(): Ledger {
  ledger ??= new Ledger({
    pool: new pg.Pool({ connectionString: loadEnv().DATABASE_URL, max: 4 }),
  });
  return ledger;
}
