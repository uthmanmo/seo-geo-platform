# M2 Google connection storage review

Scope: source migration `0041`, schema mirror and synthetic tests. No production migration, data backfill, live request/token, role changes to existing tables or release flag changes. No route, adapter or scheduler writes to the table.

Rows are scoped to the same workspace and site by composite foreign key. Active writes require a currently verified matching host, GSC exact property or eligible GA4 reference shape, tenant owner/admin and the authenticated actor. FORCE RLS hides grants from other roles and tenants. The ciphertext shape is a guardrail, not proof of encryption. The next adapter must use the existing versioned keyring with workspace/site/provider/property/revision AAD, consume a trusted and grant-bound inventory, check current verified site and policy before use, and never serialize the sealed grant to browser or logs.

Updates advance the revision exactly once. Disconnect retains the existing bound ciphertext and property but forbids changing them in the same transition. Later usage must check connected status and revalidate eligibility; a local disconnect is not Google-side revocation. Application writes need expected-revision predicates and a reviewed reconnect race plan. No delete/truncate grant, purge, provider revocation, or storage retention claim. The retention/offboarding policy and read-side API are release gates.
