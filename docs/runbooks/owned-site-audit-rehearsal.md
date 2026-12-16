# Private owned-site audit rehearsal: readiness checklist

**Status: preparation only.** This is not permission to provision, publish, deploy, enable crawling, change DNS, spend, collect credentials, or connect any Google product. The approved first release scope is site ownership, one manually started audit, and viewing its result. PDF, emails, weekly audits, Google and additional public features are not part of this rehearsal.

## What we have proved locally

Use the [first-audit evidence record](first-audit-evidence.md) to distinguish local checks from private preview and real-site rehearsal gates.

At `4b5f240480638e1316ec2a04c56ac1fb804721b6` (#371 and #372 merged), the [local proof](../../scripts/e2e-audit-proof.ts) starts with a pending fictional site. The browser will not start an audit while ownership is pending. The test uses the real verifier with an injected TXT response and records success in an isolated tenant database, then starts an audit from the browser. One dispatch pass sends it to the worker. English and Arabic screens showed matching totals and no document overflow at 1280 and 420 px. The test does not exercise the ownership form end to end or reach real DNS, external pages, or a hosted environment. Do not use its fixture timing or totals as launch evidence.

The newer test-only `bash scripts/e2e-audit-browser-check.sh` runs after `pnpm build` with Chrome, Python 3, iproute2 and Linux user, mount and network namespaces enabled. Its loopback-only resolver answers only for the fictional TXT record. The built app uses its unchanged verifier, server action and tenant database. The browser verifies rejection with no TXT, no audit while unverified, a fresh challenge verified with exact TXT, and the existing synthetic audit result journey. The crawler still uses its preexisting test fixture. This says nothing about public DNS, the browser file-check route, a private hosted app or a live website.

The meta-tag variant (`AUDIT_PROOF_METHOD=meta_tag node --import tsx scripts/e2e-audit-proof.ts`, after `pnpm build`) drives the same browser challenge form with `meta_tag` selected and checks the displayed instruction against the stored challenge, then verifies through the injected verifier: a homepage without the tag is refused as `not_found`, a tag with different content as `mismatch`, and the exact tag served from a scratch fixture file verifies the site. No outbound HTTP or DNS; the crawler still uses its test fixture. This says nothing about a public website, a hosted app, or the browser file-check route.

A separate in-process test invokes the real Check server action, site service and verifier. It supplies synthetic HTML at the HTTP boundary and substitutes session, rate-limit and persistence boundaries. It checks rejection of missing and incorrect tags, acceptance of the exact tag, the result passed to persistence, the redirect, and that a finalized challenge is not checked again. No browser, database, DNS or external HTTP is used by the action test. This does not test browser form submission, rendering, live transport or database policies.

The same action suite covers the uploaded-file method: the verifier requests the exact proof URL, refuses a missing file or nonmatching contents, and accepts the matching contents. It checks the outcome passed to persistence and the redirect using synthetic responses. No browser click or hosted verification-file request is exercised.

## Confirm before any live attempt

- **Owner decision:** approve one exact site the owner controls, one private environment and exact candidate build, and one bounded manual run. Decide the window and agree on who stops it if there is a problem. Approval of the first-release scope alone does not approve any of these actions.
- **Private access:** verify the anonymous and out-of-scope account paths are denied. Use an isolated project and database, a test workspace, one owner, no customer data, no shared preview alias, no public signup and no email delivery. Prefer access evidence from outside the owner session to a claim that a link is private.
- **Execution:** document the actual worker and audited release controls. The shipped audit constant is false and the current preview's weekly drain is not evidence of manual audit dispatch. Do not flip a global flag or use the local test hook in a hosted environment. Verify an enforceable one-site limit before permitting any live worker. Do not substitute the normal verified-site check for a rehearsal allowlist.
- **Network and limits:** agree the crawler identity/info URL and small page, depth and time caps. Confirm robots rules, egress and off-site redirects are handled conservatively. No live negative network probes are part of this exercise. Confirm usage is synthetic only and decide how the authorized owner publishes a Rasad ownership challenge; no Google account needed.
- **Stop and restore:** record the actual stop path before starting. Prefer stopping the isolated worker, disabling its scheduling and leaving the intended site's data and proof intact. Preserve only necessary sanitized evidence. Do not clean up by deleting data or credentials outside the agreed process. Review [rollback](rollback.md) and relevant [job settings](jobs-config.md), without acting on them before approval.

## Pass criteria once separately authorized

1. Test private access and see a pending site. Confirm the start control is disabled, then follow the actual ownership form. Verified status must appear only for the approved site.
2. Start one audit. Confirm one run enters the queue, is dispatched and finishes without a second run. Stop if ownership changes, a destination is outside scope, the approved cap is exceeded, or any unapproved effect occurs.
3. Compare pages checked, actual findings and credits used with source records in the isolated run. Bring up the Arabic and English results on desktop and mobile. Record build, role, elapsed time and limits. Do not publish a performance claim or advertise the test results as customer data.
4. Stop the rehearsal and record the result, open gaps and the proposed next approval. No auto-enabling schedules, release or provider connections on success.
