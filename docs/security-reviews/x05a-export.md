# X05a own-data export: security review

Scope: POST /api/account/export, `AuthService.exportAccount`, `buildAccountExport`.

## Threats and what stops them

| Threat                                                       | Control                                                                                                                       | Test                                                                                                                                              |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Another site makes the browser download or trigger an export | Origin must equal the origin of APP_URL, else 403                                                                             | apps/web/app/api/account/export/route.test.ts (missing, foreign, http origin)                                                                     |
| A stolen session cookie pulls all data                       | Password is confirmed again at the moment of export                                                                           | packages/auth account-export.integration.test.ts (wrong, empty, non-string password refused)                                                      |
| Password guessing through the export                         | Wrong passwords throttled per account, the right one refused while blocked                                                    | same file, throttle test                                                                                                                          |
| Reading another user's data by changing an id                | The user id comes from the validated session only. The form has no user field                                                 | integration tests: no other user id or email in the output                                                                                        |
| Leak of other members' data in a shared workspace            | Queries filter on the user's own id (created_by, requested_by, actor_user_id) and run under row-level security as that member | apps/web/lib/account-export.integration.test.ts: no other member name, email, site, run or action; a member gets their own slice, not the owner's |
| Leak from another workspace                                  | Only workspaces the user belongs to, each read under `withMember`                                                             | same file                                                                                                                                         |
| Secrets in the file                                          | No password hash, token hash or hashed address is selected                                                                    | integration test greps the output for hash markers, the password and the token                                                                    |
| Cached copy on a shared device or proxy                      | `Cache-Control: no-store`, `nosniff`, attachment                                                                              | route code                                                                                                                                        |
| Open redirect on failure                                     | Redirect target is built from APP_URL, a fixed path and a slug that must match a strict pattern                               | route.test.ts (bad slug gives 400, no location)                                                                                                   |
| Export used to hide activity                                 | One audit row `account.export` per workspace                                                                                  | integration test                                                                                                                                  |
| Abuse and load                                               | 3 per hour per user, at most 50 workspaces and 5000 events                                                                    | rate rule                                                                                                                                         |

## Known limits

- The rate limit counts after the password check, so the per-account throttle is the guard for guessing.
- The file is built in memory in one request. Sizes are capped as above.
- Credit ledger and findings are not included (workspace data).
