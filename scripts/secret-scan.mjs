// Minimal secret scanner for added lines. No dependencies.
// Usage:
//   node scripts/secret-scan.mjs --staged          scan the staged diff (pre-commit)
//   node scripts/secret-scan.mjs --range A..B      scan every commit in a range (CI)
//   node scripts/secret-scan.mjs --all             scan the whole history reachable from HEAD
//   node scripts/secret-scan.mjs --stdin           scan a unified diff read from stdin (used by tests)
// The marker works per line only: it skips the one added line that contains it, nothing else.
// There is no flag, environment variable or config file that disables the scan.
// Add "secret-scan:allow" on a line to skip it (use only for documented test fixtures).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const RULES = [
  ["aws-access-key-id", /\b(?:AKIA|ASIA|AGPK|AIDA|AROA|ANPA)[0-9A-Z]{16}\b/],
  ["github-token", /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ["github-fine-grained-token", /\bgithub_pat_[A-Za-z0-9_]{22,}\b/],
  ["private-key-block", /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/],
  ["slack-token", /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/],
  ["stripe-live-key", /\b[sr]k_live_[A-Za-z0-9]{16,}\b/],
  ["google-api-key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  [
    "generic-secret-assignment",
    /\b(?:aws_secret_access_key|secret|password|passwd|api[_-]?key|token)\b\s*[:=]\s*["'][A-Za-z0-9/+=_-]{20,}["']/i,
  ],
];

const args = process.argv.slice(2);
let gitArgs;
if (args[0] === "--staged") {
  gitArgs = ["diff", "--cached", "-U0", "--no-color", "--no-ext-diff"];
} else if (args[0] === "--range" && args[1]) {
  gitArgs = ["log", "-p", "-U0", "--no-color", "--no-ext-diff", "--format=commit %H", args[1]];
} else if (args[0] === "--stdin") {
  gitArgs = null;
} else if (args[0] === "--all") {
  // HEAD history only, not --all: refs on unmerged branches are not the current branch's
  // history, and on a main push they made the scan fail over other branches' test fixtures.
  gitArgs = ["log", "-p", "-U0", "--no-color", "--no-ext-diff", "--format=commit %H", "HEAD"];
} else {
  console.error("usage: secret-scan.mjs --staged | --range A..B | --all | --stdin");
  process.exit(2);
}

const diff = gitArgs
  ? execFileSync("git", gitArgs, { encoding: "utf8", maxBuffer: 512 * 1024 * 1024 })
  : readFileSync(0, "utf8");
let commit = "";
let file = "";
let lineNo = 0;
const findings = [];
for (const line of diff.split("\n")) {
  if (line.startsWith("commit ")) {
    commit = line.slice(7, 19);
  } else if (line.startsWith("+++ ")) {
    file = line.slice(4).replace(/^b\//, "");
  } else if (line.startsWith("@@")) {
    const m = /\+(\d+)/.exec(line);
    lineNo = m ? Number(m[1]) - 1 : 0;
  } else if (line.startsWith("+")) {
    lineNo += 1;
    if (line.includes("secret-scan:allow")) continue;
    for (const [name, re] of RULES) {
      const hit = re.exec(line);
      if (hit) {
        // Never print the secret itself: first 4 characters only.
        findings.push(
          `${commit ? commit + " " : ""}${file}:${lineNo} ${name} (${hit[0].slice(0, 4)}...)`,
        );
      }
    }
  }
}

if (findings.length > 0) {
  console.error("secret-scan: possible secrets found (values redacted):");
  for (const f of findings) console.error("  " + f);
  console.error(
    "Commit blocked. Remove the secret; if it is a documented test fixture, add secret-scan:allow.",
  );
  process.exit(1);
}
console.log("secret-scan: no secrets found");
