# G2: audit rows for sign-up, reset, verification, OAuth link, failed login and staff changes

Migration `0020_audit_more_events.sql`. Closes the "no audit row" item for G2 in the full inventory.

## What is recorded (all rows have a null workspace, so `app_user` cannot read them)

| action                                                             | when                                                                    | meta                                              |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------- |
| `auth.signup`                                                      | a user row is created                                                   | none                                              |
| `auth.verify_requested`                                            | a verify-email token is issued for a user                               | none                                              |
| `auth.email_verified`                                              | the first time an address is verified (not on repeats)                  | none                                              |
| `auth.reset_requested`                                             | a reset token is issued for an existing user                            | none                                              |
| `auth.oauth_link`                                                  | an OAuth account is newly linked                                        | `provider` only                                   |
| `auth.login_failed`                                                | a failed sign-in for an existing account, at most one per user per 60 s | none; `ip_hash` is the keyed hash                 |
| `staff.grant` / `staff.update` / `staff.revoke` / `staff.truncate` | any write to `staff_members`, including manual SQL                      | `db_login` (session user); the note is not copied |

Each row is written in the same statement as the change (a CTE in the definer function, or a trigger), so both happen or neither does.

## Negative tests (`packages/auth/src/audit-rows.integration.test.ts`)

- No password, password hash, token, token hash, provider account id or staff note appears in any row.
- Verifying an already verified address writes no second row.
- A reset request for an unknown address writes nothing.
- A duplicate OAuth link writes nothing.
- Failed login for an unknown address writes nothing (no enumeration, no flooding by random emails).
- Repeated failures for one account inside a minute write one row.
- A failure inside the audit write never changes the login answer.
- `app_user` sees zero audit rows, cannot insert one (42501) and cannot call the trigger function.
- Staff grant, update, revoke and truncate by the database owner are recorded.

## Known gaps (open items)

- A distributed guessing attack still writes one row per targeted account per minute. Retention (ADR-011, 90 days) bounds the size; no cleanup job is built yet.
- The staff trigger records the database login name, not a person. Who holds that login is an operations matter (see the staff runbook).
- A database superuser can disable the trigger. Off-host log shipping is not built.
- `owner_select` lets `app_owner` read audit rows; this is the role that owns the schema and is never used by the web app. It is needed by the failed-login limiter.
- Password changes through reset and sign-in by OAuth for an existing account are covered by earlier rows (`auth.password_set`, `auth.login`); no new event was added for them.
