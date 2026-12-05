# ADR-009: Search-visibility build decisions (execution plan)

Status: ACCEPTED (2026-12-05). Basis: the owner's WhatsApp message of Dec 5 2026 at 09:09 (wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0I5NjNFMjVCQTBEODUwMzQ0NEUA): he told the assistant to order his open decisions, choose what is best for the project and the business, and execute. The choices below were made by the assistant under that instruction. The owner can change any of them by a written message, and a change gets its own ADR.

## Context

`docs/specs/search-visibility-execution-plan.md` merges the two search-visibility specs and lists decisions that only the owner can make (section 5). This ADR records how each one is settled for now.

## Decision

1. **Order.** The order in the execution plan is confirmed, including its sections 3.1 to 3.3: SERP provider after income; B5, C7 and C8 in Z3; the free parts of A6 and A7 in Z7.
2. **Retention.** Build the `retention_until` column only. No deletion job, no automatic cleanup (zero-delete rule). The retention period is the owner's decision and must be made before the first third-party data is stored.
3. **TRG-\* values.** Provisional defaults live in config and are labelled provisional. They never switch a provider or spend money by themselves: they only raise a notice for the owner. The owner changes them by a written message. They are an assistant proposal, not an owner-set number.
4. **Marketing claims.** None until a feature is real and verified. The "what we promise" text in the addendum is not used.
5. **Paid providers.** No spend now. The first paid provider needs a trigger and the owner's explicit approval.
6. **Google approvals** (OAuth verification, Business Profile API, Trends alpha). Not submitted now. They are submitted only after a live domain with a public home page and privacy policy exists, only from the owner's accounts, and only on his explicit go-ahead. Legal review of the R1 and R2 items comes before building any provider adapter that depends on them. Z0 does not depend on them.
7. **Email provider and hosting.** These need the owner's accounts or payment, so they are not decided here. A comparison of free and cheap options is prepared for him (`docs/runbooks/provider-options.md`), with unchecked facts marked UNVERIFIED.

## Consequences

- Z0 (base: `sv_sites` and ownership check, provider abstraction, usage and limits tables, provenance labels, score configs) can start now. It needs no account, no spend, no external send and no deletion.
- Z1 and Z8 stay blocked on Google approvals, which stay blocked on a live domain and the owner's go-ahead.
- Items 2, 3 and 4 are open until the owner states a number or wording: they are defaults, not his decisions.
