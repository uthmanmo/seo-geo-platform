# Security review: G1 staff gate (migration 0019)

Scope: replace the `?staff=1` URL parameter on `/admin/*` with a database-backed staff check. Files: `packages/db/migrations/0019_staff_members.sql`, `apps/web/lib/staff.ts`, `apps/web/components/admin-frame.tsx`, the six admin pages, `apps/web/lib/job-overview.ts` (comment only).

## What was wrong

Admin pages decided staff from `?staff=1` (a labelled screen fixture). Any signed-in user could add it. Real data behind it: queue counts on `/admin/jobs`, and only outside production (production returned "unavailable"). The other admin screens showed fixtures. No secret or customer data was exposed; nobody real used the app. It would have been a real hole once the screens were wired to real data.

## Design

- `staff_members(user_id pk, granted_at, note)`: RLS enabled and forced, one policy for `app_owner`, all rights revoked from `app_user`.
- `auth_is_staff(uuid)`: SECURITY DEFINER, fixed `search_path`, schema-qualified, EXECUTE revoked from public and granted to `app_user` only. True only for a listed user who is not disabled and has a verified email. Answers for one id, returns no list.
- Granting and removing is a manual owner step (`docs/runbooks/staff-access.md`). There is no app code path that writes the table.
- Web: `resolveStaff` needs a session with a verified email, then asks the database. Any error, no session, or an answer that is not exactly `true` is "not staff". Pages return 404 (not 403) so the admin area is not advertised. The URL is never read.

## Negative tests (all pass)

Database (`packages/db/src/staff.integration.test.ts`, real PostgreSQL):

- not listed: false; listed but disabled: false; listed but unverified: false; unknown id and null: false.
- `app_user` cannot select, insert (cannot make itself staff), update or delete: error 42501, and the staff answer is unchanged afterwards.
- only `app_user` (besides the owner) has EXECUTE on the function; RLS is enabled and forced.

Web (`apps/web/lib/staff.test.ts`, `apps/web/app/[locale]/(app)/admin/admin-pages.test.ts`):

- no session: the database is never asked; unverified email: never asked; database error: not staff; answers `"true"`, `1`, `undefined`: not staff.
- all six admin pages return not found for a non-staff user even when `?staff=1` is passed; render for staff; unknown locale not found.

HTTP (`scripts/e2e-http.ts`, built app): a signed-in non-staff user gets 404 on `/en/admin`, `/en/admin/jobs` and `/en/admin/users` with `?staff=1`; a signed-out request goes to login.

## Open items (known gaps)

- No audit row when staff is granted or removed (manual SQL, written in the owner's own log). Auth audit rows are an open item in the inventory (G2).
- No second factor and no short session for staff yet.
- Staff identity does not distinguish roles (read-only vs change). The admin screens are read-only fixtures today. Add roles before any admin action is real.
- `/admin/jobs` still shows "unavailable" in production: reading queue counts there needs a separate check of the runtime login's rights on the queue schema.
- Not tested: a positive end-to-end with a real staff row in the HTTP script (the database and page tests cover it separately).
