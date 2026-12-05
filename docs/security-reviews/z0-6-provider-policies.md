# Security review: provisional switch triggers (Z0.6)

Scope: migration `0015_sv_provider_policies.sql`. Reviewer: the author, not independent. Global config, no tenant data, no RLS.

## What it adds

- `sv_provider_policies`: one row per category and trigger. `app_user` can read only. Nothing is seeded.
- `notify_only` has a check that forces it true. The table cannot express "switch automatically" or "spend automatically" (ADR-009 decision 3, decision 5).
- A threshold of NULL means not set. A set value needs a unit and a source (`assistant_proposal` or `owner`). Only an `owner` value may be non-provisional.

## Negative tests (real PostgreSQL)

Empty after migration. app_user insert, update, delete refused. Defaults are unset, provisional, notify-only. `notify_only = false` refused on insert and update. Value without unit or source, unit without value, negative value refused. Assistant value marked final refused. Bad key, bad category and duplicate refused. File: `packages/db/src/sv-provider-policies.integration.test.ts`.

## Known gaps

- Nothing evaluates a trigger and notifies the owner yet.
- The database cannot check that `set_by = 'owner'` is truthful: it relies on the process that writes the row (the owner role, after a written message from Othman).
