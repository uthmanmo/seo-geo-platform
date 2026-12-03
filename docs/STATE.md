# Project state

Status: T0.1 implemented on branch `t0-1-monorepo`, follow-up hardening done. The owner opens the PR and squash-merges after green CI.

## Done

- Setup: AGENTS.md, docs/00-master.md, docs/p0-spec.md, docs/STATE.md pushed to main.

## Current task

T0.1: monorepo, strict TypeScript, ESLint, Prettier, commit hooks, docs skeleton, minimal CI.

## How to run

See README.md: `pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck`.

## Decisions

- ADR-001: tooling and monorepo choices (docs/adr/ADR-001-tooling-and-monorepo.md).
- Owner decisions (2026-12-03): only T0.1 now; ADR-004 (RLS design) must be approved before any RLS migration; ADR-005 (ledger math) to be recorded with the spec update; no external accounts or secrets in P0 yet; dependency versions shown to the owner before pinning.

## Known issues

- Branch protection is not available through the repo token (and likely not on this plan): follow "PR, merge only when CI is green" by discipline.
- TypeScript 7 is not used until typescript-eslint supports it.

## Checks added after T0.1 review

- Pre-commit secret scan (`scripts/secret-scan.mjs --staged`) and CI secret scan over the PR commits. Verified: a file with a fake AWS key and a fake GitHub token is blocked, a clean commit passes.
- ESLint layering rule: packages must not import apps. Verified with scratch files: unused var, explicit any, floating promise and both import styles fail lint.
- CI triggers: pull_request and push on main only.
- Sandbox note: git hooks are disabled by default in the agent sandbox; see ADR-001.

## Next step

Owner opens the PR for t0-1-monorepo and merges after green CI, then approves T0.2. T0.3 also waits for approval of ADR-004 and ADR-005.
