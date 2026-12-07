# Where the two owner files of Dec 7 differ from the code

Files (kept unchanged, owner-approved drafts, not legal advice, not published):

- `docs/legal/owner-draft-2026-12-07-terms-privacy-faq-ar.md` (terms, privacy, FAQ draft)
- `docs/governance/owner-memo-2026-12-07-decisions-and-policy-ar.md` (owner decisions and business policy memo)

The legal draft says it was checked against commit ec187fd. The code on main when this note was written: 8053fb6 plus any later merge. Their text is not edited. This note lists the differences so nobody publishes an old claim.

## Out of date (code changed after the files were written)

| Claim in the files | What the code does now | Since |
| --- | --- | --- |
| The audit page is read-only and has no action to start an audit. FAQ "does Rasad crawl my site now": no start action. Memo summary and section 1: the customer cannot start a live audit from the UI. | Owners and admins have a Start button on verified sites, and a Cancel button for a waiting or running run. Start only creates a queued run. `AUDIT_CRAWL_ENABLED` is still false, so nothing is crawled. The FAQ answer "we do not crawl now" is still true in effect; the "no start action" part is not. | PR 158 (8053fb6) |
| Memo section 10: use a shared rate limit when there are several app instances. | Login, signup and reset throttling now use Postgres (migration 0026, table `auth_throttle`). Trusted-proxy client IP is not part of that change and stays open. Rows in `auth_throttle` are never cleaned up yet. | PR 157 (96632e5) |
| Privacy draft: no terms, privacy or contact pages (implied). | Pages /terms, /privacy, /contact exist with headings only, a draft banner and noindex. Public sign-up is closed in production until `LEGAL_PAGES_APPROVED` is "true". | PR 159 (X04), check the merge status |

## Differences between the two files themselves

- Trial: the public page says a 7-day free trial. The memo recommends hiding or correcting that page, and testing later a 14-day trial with no card and no auto-charge that starts after the first successful audit. The memo says to adopt neither before it is built and decided. The code creates no trial record (`apps/web/lib/trial-state.ts` returns null).
- Retention and backups: ADR-011 numbers (90 days audit data, 14 days backups) are an owner decision but not implemented. The memo proposes RPO 24 hours and RTO 48 hours. These two numbers are not in ADR-011 or in any recorded owner decision.

## Checked and still true

- No payment or checkout code, no invoice code. The credit ledger exists as logic and a balance page only.
- No self-service account deletion or data export.
- Roles in code: viewer, member, admin, owner (`packages/tenancy/src/roles.ts`). The files call member "member/editor".
- `NEXT_LOCALE` cookie lasts one year.
- `scripts/ops/backup.sh` and `restore.sh` exist, no schedule, no off-host storage.
- sv_ tables have no DELETE grant (ADR-011).

## Not re-checked here

- Whether the /geo route stays closed in every setting: the page calls `notFound()` unless the `geo` flag allows it.
- Mail error handling, staff gate details, anything about production (hosting, DNS, proxy, cookies, SMTP). No production was inspected.
