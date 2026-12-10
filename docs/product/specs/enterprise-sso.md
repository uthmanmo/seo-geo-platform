# Enterprise single sign-on

Status: APPROVED FOR BUILD (owner, Dec 10, 2026). Internal spec. First implementation is eligible for a synthetic security review only. No real IdP, credentials, account conversion or enforcement until release gates pass.

## Goal

Let an enterprise workspace authenticate existing invited members through its verified identity provider without changing workspace ownership or bypassing Rasad's first-party session rules in ADR-008. Semrush documents SAML 2.0 and verified domain controls. Rasad v1 proposes OIDC authorization code + PKCE via a reviewed library, not SAML parity. Confirm the first customer's IdP can support this protocol before promising compatibility. SAML, SCIM and just-in-time provisioning are separate work.

## Binding and flow

- Owner configures one approved IdP in a disabled state; a second authorized owner or staff review may be required as a release policy. Record exact verified issuer/tenant, client ID, key version and approved discovery/JWKS endpoints. Approved metadata retrieval must validate HTTPS and endpoint identity and exclude untrusted URLs. No DNS-domain suffix, email domain, callback query or IdP hint chooses a tenant or links an account.
- Tenant-scoped SSO entry uses a trusted workspace identifier. Bind a one-time expiring state, nonce and proof key to session/start, configuration revision, intended workspace and safe return route. Use a fixed callback and avoid open redirects. Verify signature with the configured issuer trust, allowlisted algorithm, exact issuer, audience/authorized party, freshness, expiry, nonce and auth claims. Rotate keys under a bounded revalidation plan; fail closed if invalid. Never persist an ID token or log a proof key.
- Match the already approved link `(workspace_id, issuer, subject)` to an existing invited or active member. First binding requires an already authenticated member with recent reauthentication and admin approval or a reviewed invitation binding. Check verified email only as supporting evidence, never the identifier. Reject conflicting or duplicate identity bindings and re-verify on config change. IdP group claims grant nothing in v1. Create only the existing first-party session after role and workspace membership checks; preserve existing MFA/step-up where required.
- Proposed tables `workspace_sso_configs` and `workspace_sso_identity_links` use `workspace_id`, versioned configuration, composite ownership references and FORCE RLS. Encrypt client credentials server-side with key version and context; return health state only. Revoke eligibility when a member loses access; disable old config revisions for future auth without deleting records. Do not change current workspace sessions silently.

## Rollout and acceptance

1. Mock provider and new tables behind false flag. Test happy path, one-time callback/state, missing invitation, two workspaces sharing email, config and audience mismatch, clock/key rotation, disabled link and role loss, no secret in logs and non-superuser RLS. Account linking and fallback recovery must have separate test coverage and security review. Do not replace existing login.
2. Offer opt-in pilot with authorized test tenants and an audited owner recovery route before any enforcement. Separate policy for pilot, optional login and required SSO. Record exactly how enforcement recovery and existing sessions work. Enabling it, granting claims or connecting an enterprise IdP needs owner approval. Rollback disables the feature and retains a known owner login path; no deletion.
3. Release gates: accepted architecture/security review against ADR-008, documented key lifecycle and routing, IdP availability check, plan/entitlement decision, privacy/legal review, and owner go-ahead. No SAML/SCIM claim or price here.

Copy for native review: Sign in with your organization / تسجيل الدخول بحساب مؤسستك; Single sign-on / تسجيل الدخول الموحّد; Configuration not active / الإعداد غير مفعّل.

## Sources checked 2026-12-10

- [Semrush SAML SSO setup](https://www.semrush.com/kb/1609-saml-sso).
- [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html), [NIST federation and assertions](https://pages.nist.gov/800-63-4/sp800-63c.html).
