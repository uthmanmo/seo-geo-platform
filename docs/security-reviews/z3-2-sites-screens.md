# Z3.2 sites screens: security review

Scope: the add-site form, the site page with the ownership check, and the server actions behind them (`apps/web/lib/sites-service.ts`, `apps/web/app/[locale]/(app)/w/[ws]/sites/`).

## What can go wrong and what stops it

| Risk | Control | Test |
|---|---|---|
| A viewer or outsider starts a check or archives a site | Every service call runs in `withMember` with a minimum role (viewer to read, admin to write); the database policies repeat the rule | `sites-service.integration.test.ts` (viewer and stranger refused), `sv-sites.integration.test.ts` (member write refused or filtered) |
| Cross-tenant access by a forged site or verification id | Workspace comes from the session and URL slug, never the form; every query filters by workspace id and RLS applies | `sites-service.integration.test.ts` (other workspace gives not_found), `sv-sites.integration.test.ts` |
| The check is used to make our server call internal addresses (SSRF) | The only fetch is `safeFetch` (refuses loopback, private, link-local, credentials in URL, off-domain redirects, oversize bodies); domains that end in digits (IP addresses) are refused by `normalizeDomain` and by a database check | core `net` and `site-verification` tests (Z1.1, Z1.2); `sites-service.test.ts` (IP-like input refused) |
| The check is spammed to use us as a request cannon | Rate limits per user: `site.check` 15 per 10 minutes, `site.change` 30 per 10 minutes (starting values, TO VERIFY); a limiter failure refuses the action | `rate-limits.test.ts` covers the limiter; the actions call it before any work |
| Reflected text from the URL (`?error`, `?result`, `?code`) | Values are mapped through fixed lists to message keys; unknown values show nothing | `sites-view.test.ts` |
| The challenge token leaks | It is a public value by design (it is published on the domain); it is shown only to members of the workspace | n/a |
| Data loss | No DELETE anywhere; archive is final and the row stays | `sv-sites.integration.test.ts` |

## Known gaps

- The ownership check reaches the network only when an owner or admin presses the button, and only for a domain they added. A domain whose DNS later points at a private address is refused at connect time by `safeFetch`; this relies on that module's tests.
- Rate-limit numbers are provisional.
- No end-to-end test of a passing check (it needs a reachable public domain); the check logic is covered by core tests with injected fetchers.
