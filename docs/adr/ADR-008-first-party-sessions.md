# ADR-008: First-party sessions and tokens on the ADR-004 auth functions

Status: ACCEPTED by the owner (decision, not a proposal). Source: Othman's WhatsApp message of Dec 4 00:40, message ID `wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUMkE4QjdBNjhCNzgxRUFEQjExM0QA` ("Option B"). It sits in the T0.5 PR because he asked for the exception to be recorded with that ID. Reason it is not a separate ADR PR: the exception is only meaningful next to the code it covers. Flag for the owner if he wants it split out.

## Context

AGENTS.md (rule 7 in the "Rules" list; the owner calls it "rule 4") says: never hand-roll crypto or auth. ADR-004 already put credential and session storage behind SECURITY DEFINER functions owned by `app_owner`, executable by `app_user`, so the app role cannot read the auth tables. A framework auth library would need direct table access and would bypass that design.

## Decision

1. **Exception, scoped to sessions and tokens only.** The application owns session and email-token logic (issue, hash, validate, expire, revoke) in `packages/auth`, on top of the ADR-004 functions. No other auth logic is exempt.
2. **Crypto primitives still come from libraries.** Password hashing is Argon2id from `@node-rs/argon2` 2.2.2 (exact pin). Random bytes, SHA-256 and HMAC come from `node:crypto`. Nothing here implements a primitive.
3. **Tokens.** 256 random bits, base64url. Only the SHA-256 of a token is stored. Email tokens are single use and purpose bound. Session tokens are always minted fresh at login, so a client-chosen value is never accepted (session fixation).
4. **Sessions.** Idle expiry with sliding renewal, plus an absolute cap enforced in SQL (`auth_touch_session`). Reset and logout-all revoke every session of the user.
5. **Six functions added in migration 0003** (total 14): `auth_mark_email_verified`, `auth_set_password`, `auth_touch_session`, `auth_find_oauth_account`, `auth_link_oauth_account`, `auth_find_user_by_id`. All SECURITY DEFINER with a fixed `search_path`, EXECUTE revoked from public and granted to `app_user`.
6. **Google OAuth** sits behind an `OAuthProvider` interface. Tests use a mocked identity provider. The real Google code exchange is not written and is UNVERIFIED. An IdP profile must carry a verified email. An existing unverified account loses its password and sessions before linking (pre-hijack defence).
7. **Throttling** is in memory behind an interface. A shared store is T0.12.

## Argon2 provenance (checked Dec 4, TO VERIFY again at install time)

`@node-rs/argon2` 2.2.2: MIT, no install scripts, published with provenance, at least 14 days old when pinned. Fallback if it ever fails: `hash-wasm` 4.13.0. Parameters m=19456 KiB, t=2, p=1 (the OWASP minimum set; TO VERIFY against the owner's policy). All numbers are configuration, none are shown to users.

## Consequences

- The security surface moves into `packages/auth`, so T0.5 is a Layer 2 task with `docs/security-reviews/t0-5.md`.
- Wiring to Next.js routes is T0.11. The mock handlers in `apps/web` must still not be mounted.
