# Admin feature flag defaults: offline read contract

Basis: the [admin spec](../design/dashboard-and-admin-control-spec.md), sections B.4 and C. The read roles are Super-Admin, Ops Admin, Analyst and Security Officer. The existing `auth_is_staff` answer cannot distinguish those roles from other staff. This code is not mounted in a page, action or API and adds no grants or database lookup.

The contract expects the application's verified server session and a future trusted server-side role lookup keyed by that session user. The assignment must match the session user. Missing/unverified sessions, unknown or unpermitted roles, mismatched assignments and lookup failures return no data. Tests cover those outcomes and the four documented read roles. No role identifier comes from a URL, cookie, form or header. An actual adapter must verify current, unambiguous role assignments and enforce the same boundary before wiring a route. Fixture role strings do not establish a storage format.

The result identifies itself as code defaults, not deployed or evaluated status. Only the explicitly listed boolean defaults from `packages/core/src/flags.ts` are returned. No environment variables, rollout targets or account settings are read or changed. The route, provider, editor, audit of changes and visual design remain separate.
