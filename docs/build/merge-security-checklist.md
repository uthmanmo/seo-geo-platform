# Merge checklist for self-merged pull requests

Applies to pull requests the build agent merges itself (owner decision C15, 2026-12-06). Every point must hold on the exact head commit that is merged. A point that cannot be met is a STOP: report it and wait.

1. Self-score of 8.5 or more, written in the PR body together with the three weakest points.
2. Every CI check is green on the current head and the PR is mergeable and clean. The merge call names that head SHA.
3. A security review file in `docs/security-reviews/<task>.md` for any change that touches authentication, authorization, tenant isolation, credits, providers, network access or secrets. It lists what changed, row level security and grants, untrusted input, secrets and logs, the negative tests, and the open gaps.
4. Any migration: tested on a real database, no DELETE or DROP of data, row level security enabled and forced on new tables, EXECUTE rights for definer functions set, migration lint passes.
5. Any outgoing request goes through `safeFetch`. No new dependency unless it is pinned exactly, at least 14 days old, and its licence was read.
6. Not allowed without the owner: turning the crawl flag on, payments, real email or other sends, new external accounts, changing `.github/workflows`, deleting any tracked file, data or branch. The PR body states the deletions line from `git diff --diff-filter=D`.
7. A merge record in `docs/STATE.md` (appended section): PR number, merge commit, score, checks.

Also always: no force-push or rebase of a pushed branch, no skipped checks, no secrets, tokens or passwords in code, logs or docs, and the secret scan on `origin/main..HEAD` before every push.
