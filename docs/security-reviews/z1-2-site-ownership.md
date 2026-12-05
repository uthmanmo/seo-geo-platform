# Security review: site ownership check (Z1.2)

Scope: `packages/core/src/site-verification.ts`, `packages/db/src/sv-verification.ts`, migration `0016_sv_verification_hardening.sql`. Reviewer: the author, not independent. No live lookup is wired: both lookups are injected, and the tests use fakes only.

## What it adds

- Challenge: a random 43-character token (32 random bytes). It is public once published and proves control only. Three methods: a DNS TXT record on `_rasad-verify.<domain>`, a text file at `/.well-known/rasad-site-verification.txt`, a meta tag in the head.
- Checks: exact match only (no prefix or substring), the whole file or record value. A meta tag counts only inside the head, not in comments, scripts, styles or the body. The domain must be a bare host name whose last label is not all digits. An expired challenge is refused before any lookup.
- Redirects: the final URL must be the domain or its `www` form, so a redirect to another host (or a look-alike such as `example.test.evil.test`) cannot prove ownership.
- In production the fetcher must be `safeFetch` (SSRF checks, pinned address, size and time limits). The verifier maps its error codes and also rejects an oversized body.
- Storage: `recordVerification` runs in the caller's tenant transaction. A final row cannot be recorded twice. A second workspace that verifies a domain already verified elsewhere is recorded as failed with `domain_already_verified` (the global unique index decides, a savepoint keeps the transaction usable).
- Migration 0016 (sv_ tables only): the update policy on `sv_site_verifications` now needs the job or an owner or admin (before, a plain member could set a row to verified by SQL). A site domain cannot end in an all-digit label, so IP addresses cannot be sites.

## Negative tests

Core (fakes, no network): wrong token, prefix, extra text, token alone; 404, 500; redirect to another host and look-alike host; blocked address and host; too large; oversized body; commented, scripted, styled and body meta tags; different meta token; wrong, missing and erroring DNS answers; expired before lookup; bad domains (`localhost`, spaces, scheme, path, IP) and bad token before lookup. File: `packages/core/src/site-verification.test.ts`.
Database (real PostgreSQL, as app_user): member cannot start or record, and cannot flip a row by SQL (0 rows changed); another workspace cannot record; a final row cannot be recorded again; domain already verified elsewhere; site of another workspace refused; bad token and bad ttl refused; IP-address domains refused. File: `packages/db/src/sv-verification.integration.test.ts`.

## Known gaps

- Nothing calls the verifier yet and no real DNS or HTTP lookup has run (UNVERIFIED against real sites).
- Expiry of a verified site is not decided: a site stays verified forever once verified. Options for the owner or the assistant under ADR-009: never expire, re-check every N days (number needed), or re-check on a change signal. Open item.
- The challenge TTL is a required argument with no default: the number is a product decision.
- A site verified by DNS or file proves control at one moment only. A domain that changes hands later stays verified until a re-check exists.
