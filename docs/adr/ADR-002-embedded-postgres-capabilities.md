# ADR-002: Embedded PostgreSQL for development, service container as authority

Status: accepted for T0.2 (owner chose option B on 2026-12-03). CI container column filled from the first CI run on the PR (see "CI container results").

## Context

AGENTS.md addendum: no Docker locally, so local development and tests use an embedded PostgreSQL started by `pnpm db:dev`. The spec requires RLS, FORCE RLS, an append-only ledger trigger, citext and advisory locks. This ADR records what the embedded build supports and how it differs from the PostgreSQL container used in CI.

## Decision

- Local dev and fast tests: `embedded-postgres` 18.6.0-beta.19 (PostgreSQL 18.6). Pinned exactly, lockfile has integrity hashes.
- CI: service container `postgres:18.7`, pinned by tag and index digest `sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` (digest verified against registry-1.docker.io on 2026-12-03). **The CI container is the authority for RLS and all database behavior.** The embedded build is for development speed only.
- Option A (embedded 19.0.0-beta.20, PostgreSQL 19.0) was rejected by the owner: the package was 10 days old and the 14-day rule has no exception. PostgreSQL 19 images exist (`postgres:19.0`), so moving to 19 later is a one-line change in the workflow plus a new embedded pin once the package is older than 14 days.
- Both clusters are initialized with the same flags: `--encoding=UTF8 --locale=C.UTF-8 --locale-provider=icu --icu-locale=ar`. The embedded script passes them via `initdbFlags` (`packages/db/src/embedded.ts`); the CI container passes them via `POSTGRES_INITDB_ARGS`. Result: UTF8 encoding and the ICU Arabic collation by default in both.

## Development convenience only, accepted risks

- `embedded-postgres` is declared only in `devDependencies` of `packages/db` and is imported by exactly one file, `packages/db/src/embedded.ts`, which only dev scripts (`db:dev`) and tests use. `packages/db/src/index.ts` does not re-export it, so no application or worker code can pull it in. Three guards enforce this: a test (`packages/db/src/dev-only.test.ts`) that checks the package manifests, the import sites and the index file; an ESLint `no-restricted-imports` rule that bans the import everywhere except `embedded.ts`; and the production install, which omits devDependencies.
- **The CI container `postgres:18.7` is the authority for RLS tests and migration tests.** A passing embedded run never replaces a CI run.
- Accepted risks, approved by the owner on 2026-12-03: single maintainer, beta status of the package, no npm provenance attestations.

## Pinned CI image and where to check it

Image: `postgres:18.7@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` (multi-architecture index digest). Checked on 2026-12-03 from two sources: the Docker registry manifest header (`docker-content-digest` for `registry-1.docker.io/v2/library/postgres/manifests/18.7`) and the Docker Hub API `https://hub.docker.com/v2/repositories/library/postgres/tags/18.7` (tag last updated 2026-11-26, same digest). To check by hand: Docker Hub tag page for `postgres` (library image), tag `18.7`, and compare the index digest; or run `docker buildx imagetools inspect postgres:18.7`. These are lookups of public registry data by the agent; the digest has not been independently confirmed by anyone else.

## Supply chain facts (embedded-postgres)

- Publisher: npm user `leinelissen` (lei@codified.nl), sole maintainer of both `embedded-postgres` and the platform package `@embedded-postgres/linux-x64`. Repository: https://github.com/leinelissen/embedded-postgres (MIT). No npm provenance attestations (`dist.attestations` is null) and no signed build link, so the binaries cannot be traced to a public build by provenance. This is why it is limited to devDependencies.
- Install-time behavior: `embedded-postgres` depends on `pg` and `exit-hook`, and has optional per-platform packages (`@embedded-postgres/<os>-<cpu>`). pnpm installs the matching one from the npm registry (59 MB for linux-x64) with a sha512 integrity hash in `pnpm-lock.yaml`. Nothing else is downloaded at install time. The platform package has one `postinstall` script, `scripts/hydrate-symlinks.js`, which only recreates symlinks listed in its own `native/pg-symlinks.json`. pnpm blocks dependency build scripts by default; `pnpm-workspace.yaml` allows exactly two: `@embedded-postgres/linux-x64` (that symlink script) and `esbuild` (binary check).
- Lockfile integrity: `embedded-postgres@18.6.0-beta.19` sha512-EInqEn8w...xtRsg== and `@embedded-postgres/linux-x64@18.6.0-beta.19` sha512-U7sqNsI2...BZbw== match the registry values.
- The binaries are compiled by gcc 7.5 on Ubuntu 18.04 (as reported by `version()`), unlike the Debian build in the official image.

## Capability results (embedded, real output from `packages/db/src/embedded.test.ts`)

| Check                                           | Embedded 18.6 result                                                                                                                                                                                                                               |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Version                                         | `PostgreSQL 18.6 on x86_64-pc-linux-gnu, compiled by gcc (Ubuntu 7.5.0-3ubuntu1~18.04) 7.5.0, 64-bit` (180006)                                                                                                                                     |
| Encoding, collation                             | UTF8, `C.UTF-8` libc locale, locale provider ICU, ICU locale `ar`, 724 ICU collations                                                                                                                                                              |
| gen_random_uuid()                               | works (built in)                                                                                                                                                                                                                                   |
| citext                                          | available (1.8), `'a'::citext = 'A'::citext` is true. The lower(email) fallback is not needed                                                                                                                                                      |
| Other extensions                                | pgcrypto 1.4, pg_trgm 1.6, uuid-ossp 1.1 (60 contrib extensions available in total)                                                                                                                                                                |
| Non-superuser role that does not own the tables | works. `app_user` and `app_owner`: rolsuper false, rolbypassrls false; tables owned by `app_owner`                                                                                                                                                 |
| RLS and FORCE RLS                               | relrowsecurity true, relforcerowsecurity true. Superuser sees all rows (bypass proven). Non-superuser with no `app.user_id`: 0 rows. With `app.user_id` set transaction-locally: only its own row. Table owner without context (FORCE RLS): 0 rows |
| WITH CHECK                                      | cross-user insert fails with `new row violates row-level security policy`. Cross-user update affects 0 rows                                                                                                                                        |
| set_config(..., true)                           | transaction-local: empty string after commit                                                                                                                                                                                                       |
| Append-only trigger                             | UPDATE and DELETE both raise `ledger is append-only`                                                                                                                                                                                               |
| Advisory locks                                  | session lock: first true, second while held false, second after release true; `pg_try_advisory_xact_lock` true                                                                                                                                     |
| Arabic text                                     | round-trips in UTF8; `char_length` counts code points correctly (4, 4, 6); a word with diacritics is distinct from the bare word (3 vs 5 code points); default ICU order of ت ب آ ا أ is أ ا آ ب ت; `COLLATE "C"` order (code point) is آ أ ا ب ت  |

The same checks (`checkCapabilities` in `packages/db/src/capabilities.ts`) run against the CI container in the "Postgres service smoke test" step.

## Differences between embedded and the CI container

- Minor version: embedded 18.6, CI 18.7 (same major, so the SQL and RLS behavior should be the same; minor differences are security and bug fixes).
- Build: embedded is the community-style build from the npm package (gcc 7.5, Ubuntu 18.04); CI is the Debian-based official image. ICU library versions can differ, so ICU collation order of rare characters can differ between them. Tests rely on explicit expectations only for the common Arabic letters, and on `COLLATE "C"` for exact order.
- Initial defaults without our flags: the first embedded run (before we set flags) created a SQL_ASCII database with the C locale, and the official image defaults to UTF8 with `en_US.utf8`. Setting the same initdb flags in both removes this difference. Anything that creates its own cluster (for example a database on Neon or Supabase) must also be created as UTF8; Neon and Supabase default to UTF8 (TO VERIFY per project when created).
- Extensions: both ship the standard contrib set. Provider-specific extensions are not available locally.
- Resources and configuration: embedded uses default settings (`max_connections` 100, 128 MB shared buffers) and listens on loopback only; it runs as the current OS user without root.
- Embedded runs as superuser `postgres`; the app must never connect with it. RLS tests connect as a non-superuser role (see ADR-004, pending).

## Arabic: encoding, sorting and search

- Encoding: UTF8 in both clusters, set explicitly (`--encoding=UTF8`). Locale provider ICU with default ICU locale `ar` (`--locale-provider=icu --icu-locale=ar`), libc locale `C.UTF-8`.
- Sorting decision: use the database default collation (ICU `ar`) for ordering Arabic text such as names. It orders the alef forms together before ba (`أ ا آ ب ت`), unlike code point order (`آ أ ا ب ت`), which is only acceptable when a stable, language-blind order is wanted (use `COLLATE "C"` explicitly then). A 13-word list (`ARABIC_SORTED_EXPECTED`) is asserted identically on the embedded cluster and on the CI container, so any difference in ICU versions shows up as a failing test.
- Search decision: use a separate non-deterministic ICU collation for matching, `create collation arabic_search (provider = icu, locale = 'ar-u-ks-level1', deterministic = false)`. At primary strength it ignores diacritics (`محمد` = `مُحَمَّد`), treats alef with and without hamza as equal (`أحمد` = `احمد`), and treats ya and alef maksura as equal (`علي` = `على`). It deliberately does NOT equate ta marbuta and ha (`مدرسة` is not `مدرسه`) because that changes meaning. `LIKE` prefix search works with it on PostgreSQL 18 (`مُحَمَّد علي` LIKE `محمد%`). Caveats: non-deterministic collations cannot back unique constraints or ordinary b-tree equality lookups the same way; normal text search indexing for Arabic (trigram or full text) is a later decision, not made here.
- Embedded result for all of the above is in the table above and in `packages/db/src/embedded.test.ts`; the same assertions run in `ci-container.test.ts`.

## CI container results

Source: CI run https://github.com/uthmanmo/seo-geo-platform/actions/runs/47071181399 (commit f123c0e), step "Postgres service smoke test", job log lines shown with the verbose reporter. The smoke test executed (not skipped): the guard test and the capability test both show a check mark, and the capability test ran for 348 ms.

```
CI CONTAINER VERSION: PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit
```

Side by side (both from the same `checkCapabilities` code and the same initdb flags):

| Check                                                          | Embedded 18.6                                                                | CI container 18.7            |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------- |
| versionNum                                                     | 180006                                                                       | 180007                       |
| Build                                                          | gcc 7.5.0, Ubuntu 18.04                                                      | gcc 14.2.0, Debian 13 (pgdg) |
| Encoding / ICU locale                                          | UTF8 / ar                                                                    | UTF8 / ar                    |
| ICU collations available                                       | 724                                                                          | 871 (newer ICU library)      |
| Extensions (citext, pg_trgm, pgcrypto, uuid-ossp)              | 1.8, 1.6, 1.4, 1.1                                                           | 1.8, 1.6, 1.4, 1.1           |
| gen_random_uuid, citext case-insensitive                       | works, true                                                                  | works, true                  |
| RLS, FORCE RLS, non-superuser non-owner role                   | all as expected                                                              | identical                    |
| Cross-user insert blocked, update count, owner without context | true, 0, 0                                                                   | true, 0, 0                   |
| set_config after commit                                        | empty string                                                                 | empty string                 |
| Append-only trigger                                            | `ledger is append-only` (UPDATE, DELETE)                                     | identical                    |
| Advisory locks                                                 | true, false, true, xact true                                                 | identical                    |
| Arabic default order of ت ب آ ا أ                              | أ ا آ ب ت                                                                    | أ ا آ ب ت                    |
| Arabic code point order                                        | آ أ ا ب ت                                                                    | آ أ ا ب ت                    |
| 13-word Arabic sort (`sortedWords`)                            | identical list                                                               | identical list               |
| Arabic search collation results                                | diacritics, alef-hamza, LIKE, ya/alef maksura equal; ta marbuta/ha not equal | identical                    |

Differences observed: the minor version, the compiler and OS build, and the number of ICU collations (871 vs 724, so the CI container has a newer ICU). None of them changed any result checked here. Because the ICU versions differ, ordering of rare characters outside the tested set is not guaranteed to be identical; the CI container is the authority.

## PostgreSQL versions on the free-tier providers we may use later

- Neon: supports Postgres 14, 15, 16, 17, 18 and 19; 18 is the default for new projects; each project stays on the major version chosen at creation. Sources: https://neon.com/docs/postgresql/postgres-version-support (last updated 2026-11-20) and https://neon.com/docs/reference/compatibility (last updated 2026-11-18). Postgres 19 is documented as not supporting some features yet. TO VERIFY: whether any version restriction applies to the free plan (the pages do not mention one).
- Supabase: official pages show hosted projects on Postgres 15.x and 17.x (changelog "PostgreSQL 15.19 / 17.11 minor release") and that Postgres 14 support ended on 2026-07-01 (https://supabase.com/changelog/45827-deprecation-notice-support-for-postgres-14-ending-on-1st-july-2026). Upgrade guidance is at https://supabase.com/docs/guides/platform/upgrading. TO VERIFY: whether Postgres 18 is available for new hosted projects; I could not confirm that from official sources. If Supabase is chosen and only 17 is offered, local and CI would need PostgreSQL 17 or the provider choice changes.
- Consequence: choose Neon for PostgreSQL 18 parity, or re-verify Supabase before choosing it.

## Consequences

- Fast local loop without Docker; CI decides correctness.
- `embedded-postgres` is beta software from a single maintainer without provenance: kept to devDependencies, not used in any deployed code path.
- Revisit when `embedded-postgres` 19.x is older than 14 days and when the provider's version is known.
