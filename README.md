# seo-geo-platform

AI-era SEO + GEO platform, Arabic-first. Start with `AGENTS.md`, then `docs/STATE.md`.

## Requirements

- Node 22 (`.nvmrc`)
- pnpm 12.22.0 (`corepack enable`; the `packageManager` field selects it)

## Commands

```sh
pnpm install --frozen-lockfile
pnpm lint        # eslint + prettier --check
pnpm typecheck   # tsc in every workspace via turbo
pnpm format      # prettier --write
pnpm secret-scan # scan the staged diff for secrets (also runs in pre-commit and CI)
```

Set `TURBO_TELEMETRY_DISABLED=1` to turn off Turborepo telemetry.

## Layout

- `apps/web`, `packages/core`, `packages/db`: placeholders for later P0 tasks
- `docs/`: blueprint, P0 spec, `STATE.md`, `adr/` decision records
