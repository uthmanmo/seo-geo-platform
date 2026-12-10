# Rasad build rules: zero deletion

## Before and during every run

- Do not delete, remove, clean, prune or use a removal command against any path outside `/tmp/rasad-scratch/`. This applies to tracked and untracked files, caches, test output, and temporary files. Examples include `rm`, `git clean`, `unlink`, and `fs.rm` or `fs.unlink`. Do not use renames to work around this rule. Do not delete branches. In-place edits to existing project files remain subject to the owner's existing scope and overwrite reporting rules.
- Take a baseline with `node scripts/zero-delete.mjs` before work and again after creating files that should be protected. For CI-like local runs, first create `/tmp/rasad-scratch/` and export `TMPDIR=/tmp/rasad-scratch` so test libraries put their temp files there. Install dependencies with `pnpm install --frozen-lockfile` to set up the repository's Husky hooks. Do not bypass the hooks.
- Screenshot and browser-test helpers write to unique runs under `/tmp/rasad-scratch/`, including any extra captures, browser profiles and test mail. Do not copy raw outputs into the repo for cleanup later. Inspect them in scratch and attach them to the review when needed. Repo build tools still own their build outputs and dependency caches.
- Cleanup is limited to the current run's own scratch files. Verify the resolved path is under `/tmp/rasad-scratch/`, not a symlink target outside it. Report any cleanup with a count under `Temp cleanup`, including zero when no cleanup occurred. A scratch path alone does not make worktrees, active runs or guard snapshots disposable.
- If deletion outside scratch seems necessary, stop. Report the exact name, location and reason; wait for the owner's exact-item written approval before planning any exception. Do not delete it or recreate something that disappeared while waiting. Report an accidental deletion immediately.

## Automated checks and limitations

The commit hook checks staged and unstaged tracked deletions (renames count as removals) and compares the working tree against its last passing untracked-file snapshot. A file that is staged after being untracked remains present in the snapshot check. The push hook also checks outgoing commits, even if a later commit reintroduces the file, and rejects deletion of a ref. `pnpm prepush` runs the local guard and both secret scans. On a workstation where Husky is disabled, enable the repo hooks before relying on them.

CI checks incoming commit history and compares the checks job's own working tree before and after the suite. CI cannot know what was untracked on another machine. The first local run establishes its baseline; it cannot recover earlier paths. Git cannot see files outside that worktree or paths created and removed between snapshots. To avoid false failures from the ordinary build lifecycle, the untracked snapshot excludes regenerable tool directories (`node_modules`, `.next`, `.turbo`, `dist`, `dist-css`, `coverage`); tracked files are always checked. This is detection, not permission to delete excluded files or a filesystem lock.

Snapshot data contains relative path names only and stays in scratch. A failed check preserves the last passing snapshot. Do not reset the snapshot to hide a failure.
