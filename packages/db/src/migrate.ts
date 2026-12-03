import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Client } from "pg";

export const MIGRATIONS_DIR = join(import.meta.dirname, "../migrations");

// Cluster-wide lock key so two runners (or two test databases) never create roles at once.
const LOCK_KEY = "7240318";

export interface MigrationFile {
  name: string;
  sql: string;
  checksum: string;
}

export async function readMigrations(dir: string = MIGRATIONS_DIR): Promise<MigrationFile[]> {
  const names = (await readdir(dir)).filter((n) => n.endsWith(".sql")).sort();
  const files: MigrationFile[] = [];
  for (const name of names) {
    if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(name)) throw new Error(`bad migration file name: ${name}`);
    const sql = await readFile(join(dir, name), "utf8");
    files.push({ name, sql, checksum: createHash("sha256").update(sql).digest("hex") });
  }
  return files;
}

/**
 * Forward-only migration runner. Applies unapplied files in order, each in its own transaction.
 * An applied file whose content changed is an error: fix forward with a new file, never edit.
 * Connect as a role that can create roles and extensions (see 0000).
 */
export async function migrate(client: Client, dir: string = MIGRATIONS_DIR): Promise<string[]> {
  const files = await readMigrations(dir);
  await client.query("select pg_advisory_lock($1::bigint)", [LOCK_KEY]);
  try {
    await client.query("create schema if not exists migrations_meta");
    await client.query("revoke all on schema migrations_meta from public");
    await client.query(
      `create table if not exists migrations_meta.schema_migrations (
         name text primary key, checksum text not null, applied_at timestamptz not null default now())`,
    );
    await client.query("revoke all on migrations_meta.schema_migrations from public");
    const done = await client.query<{ name: string; checksum: string }>(
      "select name, checksum from migrations_meta.schema_migrations",
    );
    const applied = new Map(done.rows.map((r) => [r.name, r.checksum]));
    const ran: string[] = [];
    for (const file of files) {
      const seen = applied.get(file.name);
      if (seen !== undefined) {
        if (seen !== file.checksum) {
          throw new Error(
            `migration ${file.name} changed after it was applied: fix forward instead`,
          );
        }
        continue;
      }
      await client.query("begin");
      try {
        await client.query(file.sql);
        await client.query("reset role");
        await client.query(
          "insert into migrations_meta.schema_migrations (name, checksum) values ($1, $2)",
          [file.name, file.checksum],
        );
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
      ran.push(file.name);
    }
    return ran;
  } finally {
    await client.query("select pg_advisory_unlock($1::bigint)", [LOCK_KEY]);
  }
}
