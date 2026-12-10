import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath, URL } from "node:url";

const script = fileURLToPath(new URL("./zero-delete.mjs", import.meta.url));
const scratch = "/tmp/rasad-scratch";
mkdirSync(scratch, { recursive: true, mode: 0o700 });

function fixture() {
  const dir = mkdtempSync(join(scratch, "zero-delete-test-"));
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  git("config", "user.email", "fixture@example.test");
  git("config", "user.name", "Guard fixture");
  git("config", "commit.gpgsign", "false");
  git("config", "core.hooksPath", join(dir, "fixture-no-hooks"));
  const put = (path, body = "fixture\n") => writeFileSync(join(dir, path), body);
  const move = (path) => renameSync(join(dir, path), `${dir}-${path}`);
  const run = (args = [], input) =>
    spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: "utf8", input });
  put("tracked.txt");
  put(".gitignore", "*.png\n");
  git("add", ".gitignore", "tracked.txt");
  git("commit", "-qm", "Initial fixture");
  return { git, put, move, run };
}

function blocked(result, pattern) {
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, pattern);
}

function passed(result) {
  assert.equal(result.status, 0, result.stderr);
}

test("detects working-tree and staged tracked deletions, even when staged as a rename", () => {
  const { git, put, move, run } = fixture();
  passed(run());
  move("tracked.txt");
  blocked(run(), /tracked\.txt/);
  put("another.txt");
  git("add", "-A");
  blocked(run(), /tracked\.txt/);
});

test("preserves snapshot across failures; detects ignored untracked output becoming missing", () => {
  const { git, put, move, run } = fixture();
  put("local.png");
  put("new.txt");
  passed(run());
  git("add", "new.txt");
  passed(run());
  move("local.png");
  blocked(run(), /local\.png/);
  blocked(run(), /local\.png/);
});

test("history and push guards detect a deletion even if a later commit re-adds the file", () => {
  const { git, put, move, run } = fixture();
  const base = git("rev-parse", "HEAD");
  passed(run(["--history", base, base]));
  move("tracked.txt");
  git("add", "-u");
  git("commit", "-qm", "Delete fixture");
  put("tracked.txt");
  git("add", "tracked.txt");
  git("commit", "-qm", "Reintroduce fixture");
  const head = git("rev-parse", "HEAD");
  blocked(run(["--history", base, head]), /tracked\.txt/);
  blocked(run(["--push"], `HEAD ${head} refs/heads/main ${base}\n`), /tracked\.txt/);
  blocked(
    run(["--push"], `(delete) ${"0".repeat(base.length)} refs/heads/main ${base}\n`),
    /Ref deletion/,
  );
});
