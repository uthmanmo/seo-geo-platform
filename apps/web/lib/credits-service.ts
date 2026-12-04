import { Ledger } from "@seo-geo/credits";
import { getPool } from "./db-pool";

let ledger: Ledger | undefined;

/** Process-wide ledger, built lazily so a build or prerender never opens the database. */
export function getLedger(): Ledger {
  ledger ??= new Ledger({ pool: getPool() });
  return ledger;
}
