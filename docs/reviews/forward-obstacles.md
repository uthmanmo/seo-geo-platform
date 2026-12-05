# Forward obstacle review (2026-12-05)

Asked by the owner: nothing should become an obstacle for the project's future. This is a short read of the code, schema and config as of main after Z3.5. Each row says what is hard to change, how hard, and what to do. Nothing was deleted or changed by this review. Items marked "owner" need a product decision.

## Schema and migrations

| Item                                                                                                           | Where                    | How hard to change                                                                          | Suggestion                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Migrations are forward-only (0000 to 0018, next free 0019)                                                     | `packages/db/migrations` | By design. A mistake is fixed by a new migration, never an edit.                            | Keep. Check the next free number on live main before each migration PR.                                                                     |
| CHECK lists on `sv_sites.status`, `method`, `sv_audit_findings.source` (`html`, `cwv`, `robots`), run `status` | 0011, 0018               | A new value needs a new migration that replaces the constraint. No data is deleted by that. | Fine. When a new source is needed (for example `geo`), write that migration in the same PR as the code.                                     |
| Finding codes are NOT an enum: only `^[a-z0-9_]{1,60}$`                                                        | 0018                     | Easy. Z3.4 to Z3.6 added 10 codes with no migration.                                        | Keep this property. Do not add a code list to the schema.                                                                                   |
| `detail` capped at 200 chars, `failure_code` at 60                                                             | 0018                     | A migration to widen.                                                                       | Fine. Details are facts, not text.                                                                                                          |
| `sv_` tables have no DELETE grant (archive by status)                                                          | 0011 to 0018             | Retention or erasure later needs a deliberate migration and an owner decision.              | Owner: decide retention before the first real customer data (rate_limits cleanup and audit retention are deferred by the owner, not built). |
| One verified owner per domain, global across tenants                                                           | 0011                     | A shared or agency model would need a schema change.                                        | Owner: confirm this stays true for agencies managing client sites.                                                                          |

## Constants and config in code

| Item                                                          | Where                                                | Note                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Crawl go-live switch `AUDIT_CRAWL_ENABLED = false`            | `packages/core/src/audit-job.ts`                     | Going live is a code change plus deploy. That is a deliberate gate today. If the owner prefers a config switch, it should be an env value that must be the exact string `true`, plus a token and a host check; not changed here because it is a go-live decision. |
| Verification TTL 72 h                                         | `apps/web/lib/sites-service.ts`                      | Labelled TO VERIFY. One constant. Owner decides.                                                                                                                                                                                                                  |
| Rate limits (`site.change` 30/10 min, `site.check` 15/10 min) | `apps/web/lib/rate-limits.ts`                        | Provisional, one file.                                                                                                                                                                                                                                            |
| Hard ceilings maxPages 1000, maxDepth 10                      | `audit-job.ts`                                       | Engineering ceilings, not plan limits. Plan limits are owner items.                                                                                                                                                                                               |
| Severity labels per finding code                              | `packages/core/src/audit-report.ts` (`FINDING_META`) | Assistant proposal, one table, flagged provisional in the UI.                                                                                                                                                                                                     |
| JSON-LD required properties                                   | `packages/core/src/structured-data.ts` (`RULES`)     | Not checked against schema.org or Google docs (TO VERIFY). One table.                                                                                                                                                                                             |
| AI crawler tokens                                             | `packages/core/src/geo-readiness.ts` (`AI_CRAWLERS`) | Not checked against provider docs (TO VERIFY). One table.                                                                                                                                                                                                         |
| Feature flags `geo`, `reports`                                | `packages/core/src/flags.ts`                         | File-backed, compile-time. Fine for P0. A per-workspace flag would need a table.                                                                                                                                                                                  |
| Crawler product token                                         | injected, never defaulted                            | Good: owner names it. Tests use the placeholder `TestOnlyPlaceholderBot`.                                                                                                                                                                                         |

All of these are single places. None is spread across files. The risk is only that a provisional number is mistaken for a decision, so each one carries a label in code or in the UI.

## Locales and keys

- `LOCALES` in `packages/i18n/src/locales.ts` is `ar`, `en`, but ten catalog folders exist (`ar`, `de`, `en`, `es`, `fr`, `hi`, `id`, `pt-BR`, `tr`, `ur`). Eight have `null` values by design (English fallback). Turning one on means adding it to `LOCALES` and writing the text; nothing structural blocks it. Owner: which locales and when.
- Catalog files must be nested objects. next-intl cannot read dotted keys inside a file (found and fixed in Z3.3). The i18n test now counts keys, so a flat file would fail.
- Arabic text everywhere is a seed and needs native review before it is shown to customers.
- Audit finding text is looked up by key `audit.finding.<code>`. A code without a key falls back to `audit.finding.unknown`, so a new code never breaks a page, but it should get a key in the same PR (the core test enforces this for the known codes).

## Provider coupling

- Email goes through an interface (`packages/providers/src/email-provider.ts`) with file and SMTP implementations. A rule test (`sdk-import-rule.test.ts`) blocks vendor SDK imports outside the provider package. No paid provider is wired.
- Search data providers: tables and policies exist (0012, 0015), notify-only triggers, no provider code. Nothing to unwind.
- Web reaches the db only through `@seo-geo/db/sites` (the Next build cannot resolve the `.js` specifiers of the db index). New web features must add to that entry, not import the index.

## Tooling

- Local `pnpm prepush` stops on an old pushed commit (01d5bb9) in its secret scan range. The scan is run by range (`origin/main..HEAD`) instead. Suggest a reviewed allowlist entry for that one commit, as its own PR, so the standard command works for anyone who joins. Not done here: it edits a security tool.
- The CI token cannot push `.github/workflows`, so a new CI check must run through an existing command.
- Docker is not available locally. CI (postgres 18.7) is the authority for database behaviour. Local embedded postgres is 18.6.

## Cheap fixes made in this review

None needed code changes. Every item above is either one constant, one table, or an owner decision. The review itself is the fix: each provisional value and each owner choice is now in one list.

## Owner questions this review surfaced

1. Retention and erasure for `sv_` data before real customer data.
2. Can an agency verify and manage a client's domain (today one verified owner per domain)?
3. Which locales go live first.
4. Should crawl go-live stay a code change (reviewable) or become an env switch.
