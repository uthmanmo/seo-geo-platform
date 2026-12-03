# Project state

Status: T0.1 in progress on branch `t0-1-monorepo` (PR into main after CI is green).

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

## Next step

Report T0.1 evidence (local and CI) and wait for approval before T0.2. T0.3 also waits for approval of ADR-004 and ADR-005.
