# Project rules (read before every task)

Product: AI-era SEO + GEO platform, Arabic-first.
Full context: docs/00-master.md. Current phase spec: docs/p0-spec.md.
Session state: docs/STATE.md (read it first in every session, then run `git log -10`).

## Working agreement

1. Plan before coding. For any task, first write a short plan (files, migrations, tests) and wait for approval unless I say "autonomous".
2. One task at a time, from the ordered task list. Never start the next task until the current one is green.
3. Write tests first for security-sensitive and money-related code.
4. Before saying a task is done you must run: lint, typecheck, unit tests, integration tests. Paste the real output. Never claim success without output.
5. If a test fails, fix the code, not the test, unless the test itself is wrong; if you change a test, explain why.
6. Do not invent facts about external limits, pricing, versions, or law. Mark them TO VERIFY and ask me.
7. Do not add dependencies without stating why; prefer well-maintained libraries; never hand-roll crypto or auth. Single exception: first-party sessions and email tokens (T0.5, ADR-008, owner message wamid ...MkE4QjdBNjhCNzgxRUFEQjExM0QA); password hashing and all crypto primitives still come from libraries.
8. Never log or commit secrets. All config via validated environment variables.
9. All user-supplied URLs go through the safe-fetch utility only.
10. Every tenant table has workspace_id and Row-Level Security. All credit changes go through the ledger service with idempotency keys.
11. Update docs and add an ADR in docs/adr/ whenever a decision deviates from the spec.
12. Commit after each green task with a clear message: "T0.N: what changed".
13. If requirements are ambiguous or you are blocked, stop and ask one precise question.
14. Stay in scope: do not build anything from later phases.
15. Report every deletion or overwrite of project files. Never delete or overwrite project files silently.
16. Git hooks do not run in this environment. BEFORE EVERY PUSH run `pnpm prepush` (secret scan on the staged diff and on the full branch history) and paste its output. Never push if it fails. Never write real secrets into any file, log or commit.

## Definition of done for any task

Code + tests + docs updated + all checks green (locally and in CI) + short summary of what changed and what is left.

---

# Environment addendum (overrides the spec where it conflicts)

Dev environment facts (verified): Node 22, pnpm via corepack, git, embedded PostgreSQL via npm, Playwright headless Chromium. NOT available: Docker, root, apt. Command time limit ~120 s per call. The machine restarts and files may be lost.

1. Source of truth is the private GitHub repo. Commit AND push after every green task. If push is not possible, produce a ZIP of the repo and tell me.
2. Maintain docs/STATE.md: done tasks, current task, how to run everything, decisions, known issues, next step. Update it before every commit. Start every session by reading it and `git log -10`.
3. T0.2 replaced: no Docker Compose. Use an embedded Postgres for local dev and tests (script: `pnpm db:dev`). Dev email: an EmailProvider adapter that writes emails to ./tmp/mail/*.html instead of sending. Document this in the README.
4. RLS: tests must run as a non-superuser role (app_user) that does not own the tables, with FORCE ROW LEVEL SECURITY enabled. Add a test that proves a superuser connection would bypass RLS and that the app never uses it.
5. Long commands: split installs and test runs into steps under 100 s. Never rely on background processes surviving between calls.
6. Heavy E2E (Playwright) run in GitHub Actions CI. Locally run only smoke tests.
7. CI (GitHub Actions) must use a real PostgreSQL service container and re-run lint, typecheck, unit, integration, e2e, audit, secret scan. A task is green only when CI is green. Paste the CI run link.
8. Secrets: never ask me to paste secrets in chat. Use the private vault flow only for the single-repo GitHub token.
9. Git hooks are disabled in this environment (core.hooksPath is forced to /dev/null). Run `pnpm prepush` manually before every push and paste the output; never push if it fails (see rule 16).
