# Owner decision: first-party audit history access

Decided December 11, 2026, 10:02:45 Asia/Riyadh, in the owner's WhatsApp conversation. The owner confirmed option 1 after the recommendation at 10:02:33. Decision reference: `wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0JBNjBGMDU5MEI1NkRFNzU0QjUA`.

- Free trial: latest audit only. No history or export under this decision.
- Paid Basic: full available audit history. This means access to stored observations and does not promise an unlimited retention period, continuous coverage, or historical backfill.
- Pro and Agency: full available audit history, advanced comparisons and export, subject to each feature's own release gates.

Implementation must distinguish paid Basic from the free trial using an authoritative entitlement. The persisted default `basic` plan is not a paid subscription signal. Do not show the new UI or mount a new history or CSV route until that check can be enforced server-side. This decision does not authorize payments, a migration, a Google connection, additional data collection or release activation.
