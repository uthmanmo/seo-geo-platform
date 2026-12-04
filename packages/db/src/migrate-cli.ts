import pg from "pg";
import { migrate } from "./migrate.js";

// Production migration runner: `pnpm --filter @seo-geo/db db:migrate`.
// Run it from a checkout or CI image that has the dev tooling (tsx, pg), not from the standalone
// web bundle. The connection string comes only from the environment and is never printed:
//   MIGRATE_DATABASE_URL   preferred; a login that may create roles and extensions on the first
//                          run and that can SET ROLE app_owner afterwards (see migration 0000)
//   DATABASE_URL_DIRECT    used when MIGRATE_DATABASE_URL is not set
// It never uses DATABASE_URL (the runtime app_user login must not be able to migrate).
// Same rules as migrate(): forward-only, one transaction per file, an applied file whose checksum
// changed is an error. Exit code 0 on success, 1 on any error. Output: the names of the files it
// applied, or "nothing to apply".

export interface MigrateCliResult {
  applied: string[];
}

export function pickUrl(env: Record<string, string | undefined>): string {
  const url = env.MIGRATE_DATABASE_URL ?? env.DATABASE_URL_DIRECT;
  if (url === undefined || url === "") {
    throw new Error("set MIGRATE_DATABASE_URL (or DATABASE_URL_DIRECT) to the owner login URL");
  }
  if (!/^postgres(ql)?:\/\//.test(url)) {
    throw new Error("the migration URL must be a postgres:// or postgresql:// URL");
  }
  return url;
}

export async function runMigrateCli(
  env: Record<string, string | undefined>,
): Promise<MigrateCliResult> {
  const url = pickUrl(env);
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
  } catch (error) {
    // The driver's message can include the host and user. Say only what failed, not where.
    const code = (error as { code?: string }).code ?? "unknown";
    // Only the message is printed by the entry point, so the cause (which may name the host) stays out of the output.
    throw new Error(`could not connect to the migration database (${code})`, { cause: error });
  }
  try {
    return { applied: await migrate(client) };
  } finally {
    await client.end();
  }
}

if (import.meta.url === `file://${process.argv[1] ?? ""}`) {
  runMigrateCli(process.env).then(
    (result) => {
      process.stdout.write(
        result.applied.length === 0
          ? "migrate: nothing to apply\n"
          : `migrate: applied ${result.applied.join(", ")}\n`,
      );
    },
    (error: unknown) => {
      const message = error instanceof Error ? error.message : "unknown error";
      process.stderr.write(`migrate: ${message}\n`);
      process.exit(1);
    },
  );
}
