# Security review: migration lint and dependency audit gates (T0.14 part 1)

Scope: `scripts/migration-lint.mjs`, `packages/db/src/migration-lint.test.ts`, the `lint` script in package.json, and a ready-to-apply workflow patch in `docs/ci-pending-workflow.md`. Reviewer: the author, not independent.

## What it adds

- Migration lint. In CI today it runs as part of `pnpm lint` in `--all` mode (destructive-statement rule on every non-grandfathered file). The range mode (immutability check against the merge base) and the audit step are in the pending workflow patch, because the agent token cannot push to `.github/workflows/` without the `workflow` scope. Rules:
  - Migrations are immutable: any change, rename or delete of a file already in the base fails. Only new files are allowed, named like `0010_short_name.sql`.
  - A destructive statement (drop table, column, schema, function, type, policy, trigger or role; truncate; delete from; alter column type; rename) fails unless the line above carries `-- allow-destructive: <reason>` with a non-empty reason. Words inside comments and string literals do not count, and `before truncate` in a trigger definition is not a truncate.
  - Migrations 0000 to 0009 are grandfathered for the destructive-statement rule only (0004 drops three policies and cannot be edited). They are still protected by the immutability rule.
- `pnpm audit --audit-level high` is in the pending workflow patch, not yet in CI: a high or critical advisory would fail the build.
- The secret scan, lint, typecheck, tests, restore drill and build steps were already in CI. The patch adds no secret and uses a secret or an external service other than the public npm registry read by `pnpm audit`.

## Negative tests

Seven destructive statements without a marker fail; an empty reason fails; a marker that is not directly above fails; M, D and R on an existing migration fail; a badly named file fails. Positive: additive file, marker with a reason, words in comments and strings, trigger on truncate, and every migration in the repository passes.

## Known gaps

- `pnpm audit` currently reports 1 moderate advisory, in esbuild 0.24.2 or older, reached only through `drizzle-kit` (dev tooling in packages/db). It does not block (threshold is high) and no upgrade was made here, because the version rules (exact pins, 14 days) need their own change. TO VERIFY with the drizzle-kit release notes.
- The lint reads SQL with line rules, not a parser. A destructive statement split across lines after the keyword, or built in a DO block with dynamic SQL, is not caught. Review still matters.
- The audit step needs the npm registry; if the registry is down the step fails and blocks merges.
- The two workflow steps need the user to grant the `workflow` scope or apply the patch (external permission, user decision).
- Not built: preview and staging deploys and the uptime check. They need an external hosting account, which is the user's decision. Branch protection (making CI required) is a repository setting, not code, and is TO VERIFY in GitHub settings.
