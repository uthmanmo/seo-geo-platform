// Operator command for preview deploys (no SMTP yet): create ONE user with an already-verified
// email, so the owner can log in on a preview where the file email provider's output is unreachable.
// Production sign-up goes through the normal email flow; this script talks to the database as
// app_owner through MIGRATE_DATABASE_URL, which never reaches Vercel.
//   MIGRATE_DATABASE_URL=... pnpm user:create-verified <email> <password> [display-name]
// The connection string comes only from the environment and is never printed. The password is the
// owner's, typed in his own terminal. Prints the email on success. Exit 1 with a fixed message on
// any error (no database text, no values).
import pg from "pg";
import { createAuthConfig } from "./config.ts";
import { createArgon2Hasher } from "./password.ts";

export interface CreateUserArgs {
  email: string;
  password: string;
  displayName: string;
}

export function parseArgs(argv: readonly string[]): CreateUserArgs | null {
  const [email, password, displayName, ...rest] = argv;
  if (rest.length > 0) return null;
  if (email === undefined || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return null;
  if (password === undefined || password.length < 10) return null;
  return { email, password, displayName: displayName ?? email.split("@")[0] ?? "user" };
}

export async function run(args: CreateUserArgs, connection: pg.PoolConfig): Promise<void> {
  const pool = new pg.Pool({ ...connection, max: 1, options: "-c role=app_owner" });
  try {
    const hasher = createArgon2Hasher(createAuthConfig().argon2);
    const hash = await hasher.hash(args.password);
    const created = await pool.query<{ id: string }>(
      "select auth_create_user($1, $2, $3, 'en') as id",
      [args.email, hash, args.displayName],
    );
    const id = created.rows[0]?.id;
    if (id === undefined) throw new Error("create failed");
    const verified = await pool.query<{ ok: boolean }>(
      "select auth_mark_email_verified($1, $2) as ok",
      [id, args.email],
    );
    if (verified.rows[0]?.ok !== true) throw new Error("verify failed");
  } finally {
    await pool.end();
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const url = process.env.MIGRATE_DATABASE_URL ?? process.env.DATABASE_URL_DIRECT;
  if (args === null || url === undefined || url === "") {
    console.error(
      "usage: user:create-verified <email> <password> [display-name] (MIGRATE_DATABASE_URL set)",
    );
    process.exit(1);
  }
  try {
    await run(args, { connectionString: url });
    console.log(`created verified user ${args.email}`);
  } catch {
    console.error("failed");
    process.exit(1);
  }
}

if (process.argv[1]?.endsWith("create-user-cli.ts")) void main();
