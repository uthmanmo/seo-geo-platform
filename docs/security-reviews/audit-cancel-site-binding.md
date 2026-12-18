# Audit cancellation site binding

Scope: the existing audit page's owner/admin cancellation path. The server action passes the route site together with the selected run. The application resolves workspace and actor from the existing server context. The query requires the exact workspace, site and run in a workspace-scoped transaction before returning an outcome from the existing cancellation function. If no row matches, no cancellation function runs and the response contains no run details.

The database still checks the current owner/admin role and workspace before changing a matching run. Database permissions, audit logging, queued/running/finished behavior, and existing stop and credit semantics are unchanged. No migration, new user role, route, feature flag or active audit is introduced.

Tests: the server action binds the site and run, the service maps absent scope matches to `not_found`, and an isolated app-role PostgreSQL test verifies that the run for the displayed synthetic site is canceled while a different site's run remains queued without a cancellation audit record. The existing low-level database authorization coverage remains in place. This is an authored review, not an independent security audit or a test of a deployed environment.
