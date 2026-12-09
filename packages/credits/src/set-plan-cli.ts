// Operator command: set the plan of ONE workspace by its slug. No billing exists yet, so this is the
// only way a plan changes. It runs as the owner role and writes the audit row (workspace.plan_changed).
//   MIGRATE_DATABASE_URL=... pnpm workspace:set-plan <slug> <basic|pro|agency>
// The connection string comes only from the environment and is never printed. Prints the slug, the old
// plan and the new plan. Exit 1 on any error with a fixed message (no database text).
import pg from "pg";
import { isWorkspacePlan, setWorkspacePlan } from "./plan.ts";

export interface SetPlanArgs {
  slug: string;
  plan: "basic" | "pro" | "agency";
}

export function parseArgs(argv: readonly string[]): SetPlanArgs | null {
  const [slug, plan, ...rest] = argv;
  if (rest.length > 0 || slug === undefined || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)) return null;
  return isWorkspacePlan(plan) ? { slug, plan } : null;
}

export async function run(
  args: SetPlanArgs,
  connection: pg.PoolConfig,
): Promise<{ from: string; to: string }> {
  const pool = new pg.Pool({ ...connection, max: 1, options: "-c role=app_owner" });
  try {
    const r = await pool.query<{ id: string }>("select id from workspaces where slug = $1", [
      args.slug,
    ]);
    if (r.rows.length !== 1 || r.rows[0] === undefined) throw new Error("workspace not found");
    return await setWorkspacePlan(pool, { workspaceId: r.rows[0].id, plan: args.plan });
  } finally {
    await pool.end();
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const url = process.env.MIGRATE_DATABASE_URL ?? process.env.DATABASE_URL_DIRECT;
  if (args === null || url === undefined || url === "") {
    console.error("usage: workspace:set-plan <slug> <basic|pro|agency> (MIGRATE_DATABASE_URL set)");
    process.exit(1);
  }
  try {
    const res = await run(args, { connectionString: url });
    console.log(`${args.slug}: ${res.from} -> ${res.to}`);
  } catch (error) {
    console.error(
      error instanceof Error && error.message === "workspace not found"
        ? "workspace not found"
        : "failed",
    );
    process.exit(1);
  }
}

if (process.argv[1]?.endsWith("set-plan-cli.ts")) void main();
