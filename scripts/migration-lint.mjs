// Migration lint (T0.14). Two rules, no dependencies:
//   1. Migrations are forward-only and immutable: a pull request may ADD migration files, never
//      edit, rename or delete one that is already in the base branch.
//   2. A destructive statement (drop table/column/schema/function/type/policy/trigger, truncate,
//      delete from, alter column type, rename) needs a comment line directly above it:
//        -- allow-destructive: <reason>
//      The reason must not be empty. The files already applied when this lint was added are
//      grandfathered, because they cannot be edited to add a comment.
// Usage:
//   node scripts/migration-lint.mjs --range A..B   check what the range changed (CI on pull requests)
//   node scripts/migration-lint.mjs --all          check every migration file (CI on main, local)
//   node scripts/migration-lint.mjs --stdin        read [{status,name,content}] as JSON (used by tests)
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIR = "packages/db/migrations";
const GRANDFATHERED = new Set([
  "0000_roles_and_schema.sql",
  "0001_ledger_integrity.sql",
  "0002_rls_grants_auth_functions.sql",
  "0003_auth_functions_flows.sql",
  "0004_workspaces_roles_invites.sql",
  "0005_ledger_expiry_candidates.sql",
  "0006_queue_schema.sql",
  "0007_settings_profile_sessions_members.sql",
  "0008_rate_limits.sql",
  "0009_audit_user_events.sql",
]);

const DESTRUCTIVE = [
  ["drop table", /\bdrop\s+table\b/i],
  ["drop column", /\bdrop\s+column\b/i],
  ["drop schema", /\bdrop\s+schema\b/i],
  ["drop function", /\bdrop\s+function\b/i],
  ["drop type", /\bdrop\s+type\b/i],
  ["drop policy", /\bdrop\s+policy\b/i],
  ["drop trigger", /\bdrop\s+trigger\b/i],
  ["drop role", /\bdrop\s+role\b/i],
  ["truncate", /^\s*truncate\b/i],
  ["delete from", /\bdelete\s+from\b/i],
  ["alter column type", /\balter\s+column\b[^;]*\btype\b/i],
  ["rename", /\balter\s+(?:table|index|type)\b[^;]*\brename\b/i],
];
const MARKER = /^\s*--\s*allow-destructive:\s*(\S.*)$/i;

/** Problems in one new migration file's text. */
export function lintContent(name, content) {
  const problems = [];
  const lines = content.split("\n");
  lines.forEach((line, i) => {
    const code = line.replace(/--.*$/, "").replace(/'(?:[^']|'')*'/g, "''");
    for (const [label, pattern] of DESTRUCTIVE) {
      if (!pattern.test(code)) continue;
      // The marker may be on the line above, or on the line above a run of comment lines.
      let j = i - 1;
      while (j >= 0 && /^\s*--/.test(lines[j]) && !MARKER.test(lines[j])) j -= 1;
      const marked = j >= 0 && MARKER.test(lines[j] ?? "");
      if (!marked) {
        problems.push(
          `${name}:${String(i + 1)}: ${label} needs a "-- allow-destructive: <reason>" comment above it`,
        );
      }
    }
  });
  return problems;
}

/** files: [{status: "A"|"M"|"D"|"R"|..., name, content?}] limited to the migrations folder. */
export function lintChanges(files) {
  const problems = [];
  for (const f of files) {
    if (f.status !== "A") {
      problems.push(
        `${f.name}: migrations are immutable; ${f.status} is not allowed (add a new file)`,
      );
      continue;
    }
    if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(f.name)) {
      problems.push(`${f.name}: name must look like 0010_short_name.sql`);
    }
    if (GRANDFATHERED.has(f.name)) continue;
    problems.push(...lintContent(f.name, f.content ?? ""));
  }
  return problems;
}

function fromRange(range) {
  // Compare against the merge base, so a base branch that moved on (other migrations merged since
  // the branch started) does not show up as deletions in this pull request.
  const [base, head] = range.split("..");
  const mergeBase = execFileSync("git", ["merge-base", base, head], { encoding: "utf8" }).trim();
  const out = execFileSync(
    "git",
    ["diff", "--name-status", "--no-renames", `${mergeBase}..${head}`, "--", DIR],
    { encoding: "utf8" },
  );
  return out
    .split("\n")
    .filter(Boolean)
    .map((row) => {
      const [status, path] = row.split("\t");
      const name = path.slice(DIR.length + 1);
      const content =
        status === "D"
          ? ""
          : execFileSync("git", ["show", `${head}:${path}`], { encoding: "utf8" });
      return { status, name, content };
    });
}

function fromDisk() {
  return readdirSync(DIR)
    .filter((n) => n.endsWith(".sql"))
    .sort()
    .map((name) => ({ status: "A", name, content: readFileSync(join(DIR, name), "utf8") }));
}

const args = process.argv.slice(2);
if (args[0] === "--range" && args[1] !== undefined) {
  run(fromRange(args[1]));
} else if (args[0] === "--all") {
  run(fromDisk());
} else if (args[0] === "--stdin") {
  run(JSON.parse(readFileSync(0, "utf8")));
} else if (import.meta.url === `file://${process.argv[1]}`) {
  process.stderr.write("usage: migration-lint.mjs --range A..B | --all | --stdin\n");
  process.exit(2);
}

function run(files) {
  const problems = lintChanges(files);
  if (problems.length > 0) {
    for (const p of problems) process.stderr.write(`migration-lint: ${p}\n`);
    process.exit(1);
  }
  process.stdout.write(`migration-lint: ${String(files.length)} migration file(s) ok\n`);
}
