# ADR-001: Tooling and monorepo choices (T0.1)

Status: accepted (owner approved the version table and T0.1 plan on 2026-12-03)

## Context

P0 needs a monorepo with strict TypeScript, linting, formatting and commit hooks (spec Section 12, T0.1). AGENTS.md rule 6 and the spec require verifying versions before pinning and avoiding versions published in the last 14 days.

## Decisions

- Package manager: pnpm 12.22.0 (workspaces), set in `packageManager` and used via corepack. Latest 12.25.1 was published 2026-11-29, so it is too new.
- Task runner: Turborepo 2.11.13.
- Language: TypeScript 6.0.3, `strict` plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. TypeScript 7.0.2 is not used because typescript-eslint 8.73.0 supports TypeScript below 6.1 only. Revisit when typescript-eslint supports 7.
- Lint: ESLint 10.15.0 (flat config), typescript-eslint 8.73.0 with strict and stylistic type-checked rules, eslint-config-prettier 10.1.8. Formatting: Prettier 3.10.1.
- Hooks: husky 9.1.7 and lint-staged 17.6.1 (pre-commit lint and format of staged files).
- Node 22 (`.nvmrc`, `engines`), @types/node 22.20.5.
- All versions are pinned exactly (no `^` or `~`). The lockfile is committed and CI installs with `--frozen-lockfile`.
- Layout: `apps/web`, `packages/core`, `packages/db` as empty placeholders so typecheck has real projects. No feature code in T0.1.
- CI (minimal for T0.1): install, lint, typecheck. Actions are pinned to full commit SHAs with the version in a comment, permissions are `contents: read`. The full pipeline is T0.14.
- Dependabot: weekly, grouped, for npm and github-actions.
- Verbatim owner documents (AGENTS.md, docs/00-master.md, docs/p0-spec.md) are excluded from Prettier so they are never reformatted.

## Consequences

- Dependency bumps need a manual check against the 14-day rule (Dependabot PRs for versions under 14 days old must wait).
- Branch protection is not available through the repo token and likely not on the private-repo free plan, so the rule "PR into main, merge only when CI is green" is followed by discipline.
