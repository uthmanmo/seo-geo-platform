# ADR-011: Data retention, deletion and backups

Status: ACCEPTED (2026-12-05). Basis: the owner approved the proposal relayed by the main agent on Dec 5 2026 at 17:09 (his decisions 4 and 5). The numbers below are his choices, not assistant guesses. Nothing here creates an account, spends money or deletes data, and no job is built by this ADR.

## Decision

1. **Audit and crawl data (sv\_ tables and their derived rows) are kept 90 days**, then become eligible for removal.
2. **Account data (users, workspaces, sites, members) is kept until the owner of the account asks for deletion.**
3. **A delete-my-data option will exist** so an account holder can ask for their data to be erased. Until it is built, deletion is a manual, written request handled by the owner.
4. **Backups are daily, encrypted, stored off the database host, and kept 14 days.**
5. **A restore test runs monthly** (the CI restore drill proves the method; the monthly test uses a real backup once one exists).

## What is not decided or not built

- No deletion job, no retention job and no backup execution exist. They need a host and a storage location, which are the owner's (docs/z-series-status.md item 1 and 4).
- sv_ tables are archive-only today (no DELETE grant). The 90-day removal needs a deliberate, separately reviewed change to that rule, with its own security review. It must not be added quietly.
- Where backups are stored, and who holds the encryption key, are still open.
- Deleting a user's data must also cover their backups within the 14-day window: a deletion request is fully effective only after the oldest backup that holds the data has expired. The privacy text must say so (legal review, item 9).

## Consequences

- The retention numbers are configuration, not code constants, when they are built.
- Any new table that holds customer data must say in its migration comment which of rules 1 and 2 applies.
