import { connection } from "next/server";
import { readyz } from "../../../lib/health";
import { getPool } from "../../../lib/db-pool";
import { logger } from "../../../lib/logger";

export async function GET(): Promise<Response> {
  await connection();
  return readyz(async () => {
    await getPool().query("select 1");
  }, logger);
}
