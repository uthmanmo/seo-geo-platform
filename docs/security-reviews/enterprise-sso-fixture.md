# Enterprise SSO fixture and architecture gate

ADR-008 permits first-party session/token management only. This fixture does not add an auth protocol, parser, callback, route, verifier, account linker, session issuer or database migration. It illustrates the post-verification policy using injected values for a consumed state and an already verified identity projection. Those are not accepted from a request or claims decode. An exact active workspace/config revision, issuer/client/nonce, preapproved identity link and current local member are required. Existing step-up requirements remain a separate outcome. The output is not a usable session or permission grant.

Required before a real adapter: choose and review a maintained OIDC library under the repo dependency rules, approve exact IdP/issuer and endpoints and fixed callback, test PKCE and replay-safe state consumption, verify signature and algorithm/audience/time/nonce rules, and perform bounded key rotation and outage handling. Revalidate the binding and role inside the session issue transaction. Do not link by email, provision from group claims or turn the fixture into an ID-token verifier.

An independent security review still needs to cover invitation linking, RLS, refresh or key failure behavior, same email across tenants, organization recovery, disabling the feature without changing existing sessions, and an opt-in pilot's entitlements and legal limits. No external IdP, new credential, current login behavior or enforcement changed by this slice.

### Independent selected-workspace check

The fixture takes a selected workspace from a trusted entry context separate from callback or identity data. Agreement among returned records alone is insufficient. Missing or mismatched selection, invalid active flags or unknown step-up requirements deny the fixture decision. This does not authenticate the entry context or define a callback transport; the adapter and live authorization remain separate.
