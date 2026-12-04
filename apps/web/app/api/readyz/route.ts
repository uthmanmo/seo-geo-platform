import { connection } from "next/server";
import { readyz } from "../../../lib/health";
import { getPool } from "../../../lib/db-pool";
import { logger } from "../../../lib/logger";
import { assertSafeRuntimeRole, type RoleFacts } from "../../../lib/db-role";

export async function GET(): Promise<Response> {
  await connection();
  return readyz(async () => {
    const pool = getPool();
    await pool.query("select 1");
    await assertSafeRuntimeRole(
      (sql) => pool.query<RoleFacts>(sql),
      process.env.NODE_ENV === "production",
    );
  }, logger);
}
