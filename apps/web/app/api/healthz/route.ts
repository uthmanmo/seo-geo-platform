import { connection } from "next/server";
import { healthz } from "../../../lib/health";

export async function GET(): Promise<Response> {
  await connection();
  return healthz();
}
