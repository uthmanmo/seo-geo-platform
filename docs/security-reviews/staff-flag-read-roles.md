# Staff role storage and the Flags read

Migration 0048 adds a nullable constrained role column to the existing owner-only staff table. It grants no roles and does not backfill staff. The four eligible values come from the existing Flags read rule, not a roster or wider permission matrix. The web login still cannot read or write the staff table; the existing staff membership update audit still applies. No role mutation route was added.

The Flags route resolves one normal cookie session. The existing allowlist sees only the role the database returned for that user and exact hashed session. The database repeats verified/enabled user, membership and current session TOTP checks in one read. No role lookup by arbitrary user ID, no grant from URL parameters, no list of staff, no hashes or identifying details in the result. Only the app database role may execute the fixed-search-path read function. The route fails closed if any input is missing, stale, unverified or unavailable. Other staff pages keep their existing configurable MFA gate.

The route presents the five code defaults reviewed in the earlier Flags policy, not effective flags, rollout targets, environment values or editor controls. Real role assignments, wider role design and native Arabic review are still open. No account or live application setting was changed.

## Admin navigation

The shared menu defaults to hiding Flags. Other admin pages first apply their existing staff checks, then use that same verified staff session for a boolean menu hint from the existing Flags read policy and database check. Missing or invalid proof, role or database access means no link. The Flags page only renders its menu after its own direct request passes the original check, which remains authoritative. No link result is persisted, and neither role nor token is returned to the menu. Other admin destinations and staff settings are unchanged.
