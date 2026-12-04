import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../../../scripts/migration-lint.mjs", import.meta.url));

interface Change {
  status: string;
  name: string;
  content?: string;
}

function lint(files: Change[]) {
  const r = spawnSync("node", [script, "--stdin"], {
    input: JSON.stringify(files),
    encoding: "utf8",
  });
  return { code: r.status, out: r.stdout + r.stderr };
}

const add = (name: string, content: string): Change => ({ status: "A", name, content });

describe("migration lint", () => {
  it("accepts a plain additive migration", () => {
    const r = lint([add("0010_add_notes.sql", "create table notes (id uuid primary key);\n")]);
    expect(r.code).toBe(0);
  });

  it.each([
    ["drop table", "drop table notes;"],
    ["drop column", "alter table notes drop column body;"],
    ["truncate", "truncate notes;"],
    ["delete from", "delete from notes;"],
    ["alter column type", "alter table notes alter column body type text;"],
    ["rename", "alter table notes rename to memos;"],
    ["drop policy", "drop policy p on notes;"],
  ])("refuses %s without a marker", (_label, sql) => {
    const r = lint([add("0010_x.sql", `${sql}\n`)]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("allow-destructive");
  });

  it("accepts a destructive statement with a reasoned marker above it", () => {
    const r = lint([
      add(
        "0010_x.sql",
        "-- allow-destructive: notes table was never used, checked in prod\ndrop table notes;\n",
      ),
    ]);
    expect(r.code).toBe(0);
  });

  it("refuses a marker with no reason", () => {
    const r = lint([add("0010_x.sql", "-- allow-destructive:\ndrop table notes;\n")]);
    expect(r.code).toBe(1);
  });

  it("refuses a marker that is not directly above the statement", () => {
    const r = lint([add("0010_x.sql", "-- allow-destructive: ok\nselect 1;\ndrop table notes;\n")]);
    expect(r.code).toBe(1);
  });

  it("ignores destructive words in comments and string literals", () => {
    const r = lint([
      add("0010_x.sql", "-- we never drop table here\ninsert into t values ('delete from x');\n"),
    ]);
    expect(r.code).toBe(0);
  });

  it("does not let a trigger on truncate count as a truncate", () => {
    const r = lint([
      add("0010_x.sql", "create trigger t before truncate on notes execute function f();\n"),
    ]);
    expect(r.code).toBe(0);
  });

  it.each(["M", "D", "R"])("refuses status %s on an existing migration", (status) => {
    const r = lint([{ status, name: "0003_auth_functions_flows.sql", content: "select 1;" }]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("immutable");
  });

  it("refuses a badly named file", () => {
    const r = lint([add("new migration.sql", "select 1;")]);
    expect(r.code).toBe(1);
  });

  it("passes on every migration in the repository", () => {
    const r = spawnSync("node", [script, "--all"], {
      encoding: "utf8",
      cwd: fileURLToPath(new URL("../../../", import.meta.url)),
    });
    expect(r.status).toBe(0);
  });
});
