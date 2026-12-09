import { PgBoss } from "pg-boss";
import { QUEUE_SCHEMA } from "./queues.ts";

/**
 * The queue client for the scheduled drain (web app, runtime login). Never installs or migrates a schema
 * (app_user has no CREATE) and runs no supervisor. Uses `.ts` specifiers like overview.ts, because the web
 * bundler does not rewrite the `.js` ones in index.ts.
 */
export function createServerlessBoss(connectionString: string, max = 2): PgBoss {
  return new PgBoss({
    schema: QUEUE_SCHEMA,
    connectionString,
    max,
    migrate: false,
    createSchema: false,
    supervise: false,
  });
}
