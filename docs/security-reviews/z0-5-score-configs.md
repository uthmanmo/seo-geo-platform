# Security review: score configs (Z0.5)

Scope: migration `0014_sv_score_configs.sql`. Reviewer: the author, not independent. No tenant data is stored here, so there is no RLS.

## What it adds

- `sv_score_configs`: global, `app_user` has SELECT only. Nothing is seeded, so no number is invented.
- Weights must be a JSON object whose values are non-negative numbers (nested values, text and null are refused).
- One active version per score (partial unique index). Versions are unique per score.
- A trigger makes an active or retired version immutable (weights, note, key, version), refuses going back to draft, and refuses reviving a retired one. It applies to the owner role too, so a stored score can always name the exact version that made it.

## Negative tests (real PostgreSQL)

app_user insert, update and delete refused. Array, text, negative, null and nested weights refused. Bad key and version zero refused. Duplicate version refused. Draft with an activation time and active without one refused. Second active version refused. Edits to an active version refused (four columns). Draft edit and activation allowed, active to draft refused, retired to active refused. File: `packages/db/src/sv-score-configs.integration.test.ts`.

## Known gaps

- The owner role can still insert a new active version directly. That is intended (it is the config path) but there is no audit row for it yet.
- Weights are not tied to a formula in code. The formula is documented as text only.
