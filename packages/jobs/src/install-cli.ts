import { installQueues } from "./boss.js";

// Deploy step: installs or upgrades the pg-boss schema and the queues, then grants the runtime role
// exactly what it needs. Run it after `db:migrate`, with the same owner login, before the worker
// starts: `pnpm --filter @seo-geo/jobs jobs:install` (or `pnpm deploy:prepare` for both steps).
//   MIGRATE_DATABASE_URL   preferred owner-capable login
//   DATABASE_URL_DIRECT    used when MIGRATE_DATABASE_URL is not set
// It never uses DATABASE_URL (the runtime login cannot create schemas). Every connection runs as
// `app_owner` (startup option role=app_owner), so the pgboss objects belong to the same owner as
// the rest of the schema whichever login is used. Safe to run on every deploy: installing twice
// changes nothing. The URL is never printed. Exit code 0 on success, 1 on any error.

export function pickUrl(env: Record<string, string | undefined>): string {
  const url = env.MIGRATE_DATABASE_URL ?? env.DATABASE_URL_DIRECT;
  if (url === undefined || url === "") {
    throw new Error("set MIGRATE_DATABASE_URL (or DATABASE_URL_DIRECT) to the owner login URL");
  }
  if (!/^postgres(ql)?:\/\//.test(url)) {
    throw new Error("the database URL must be a postgres:// or postgresql:// URL");
  }
  return url;
}

/** Adds the startup option that makes the session run as app_owner (a role the login must be able to SET). */
export function withOwnerRole(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set("options", "-c role=app_owner");
  return parsed.toString();
}

export async function runInstall(env: Record<string, string | undefined>): Promise<void> {
  const connectionString = withOwnerRole(pickUrl(env));
  try {
    await installQueues({ connectionString }, env.JOBS_RUNTIME_ROLE ?? "app_user");
  } catch (error) {
    // The driver's message can name the host or user. Print only the code, never the cause text.
    const code = (error as { code?: string }).code ?? "unknown";
    throw new Error(`could not install the queues (${code})`, { cause: error });
  }
}

if (import.meta.url === `file://${process.argv[1] ?? ""}`) {
  runInstall(process.env).then(
    () => {
      process.stdout.write("jobs: queues installed\n");
      process.exit(0);
    },
    (error: unknown) => {
      process.stderr.write(`jobs: ${error instanceof Error ? error.message : "unknown error"}\n`);
      process.exit(1);
    },
  );
}
