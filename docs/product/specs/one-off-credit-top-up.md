# One-off credit top-up

Status: APPROVED FOR BUILD (owner, Dec 10, 2026). Internal spec. Synthetic purchase and reconciliation only until payment provider, terms and release are explicitly approved.

## Product and authority

A workspace billing admin can choose a configured, non-recurring pack, see quantity and total cost in the merchant currency, and initiate checkout only after seeing the final terms. Monthly renewal behavior is unchanged. Rankdar publicly offers non-subscription packs with a stated validity period; that is not a Rasad rule. In Rasad, purchased credits never expire and usage draws from the monthly allowance first (ADR-005 amendment). No package quantity, price, currency, tax treatment, refund policy or provider assumed. Do not display a pack absent approved configuration. Paying, enabling payments and creating live processor accounts are separate authority gates.

## Order and fulfillment contract

- Define tenant-bound `credit_pack_orders` or an equivalent accepted schema. Snapshot immutable pack SKU/version, units, minor-unit total/currency, applied tax, workspace, buyer, transaction correlation and timestamps. Restrict order creation to approved billing roles; signed-out or weaker roles cannot buy. Never place secrets, card data, email or arbitrary metadata in the credit ledger. Reuse the existing append-only `purchase()` service, workspace lock, validation and idempotency rather than direct SQL balance changes.
- Server creates a provider checkout from its own versioned quote. A browser redirect can show pending but cannot grant credits. Only a verified terminal paid event with matching amount, currency, checkout, workspace and product correlation can trigger fulfillment. Validate signature against exact raw input and keep bounded replay/delivery metadata. Use a stable economic transaction key, independent of retry event IDs, to fulfill once. Mark fulfillment and credit insert atomically or use an idempotent reconciliation job if the architecture cannot host both in one transaction. Unknown, expired, mismatched or disputed orders remain non-fulfilled with a private alert.
- Do not repurpose reservation refund to reverse purchases and do not debit bought credits on chargeback without a separately accepted ledger/accounting policy. Refund communications, chargeback policy, support, tax and receipts are release-gated. Initial design exposes pending, paid/credited, denied and support-needed states without promising refunds. Existing credits and rollover unchanged. Rollback disables new starts without losing paid orders or allowing duplicate fulfillment.

## Acceptance and release gates

- Test contract first with fake checkout and verified fixtures: normal paid, invalid signature, redirect-only, amount/currency mismatch, duplicate/out-of-order deliveries, concurrent terminal events, reconciliation after worker failure, failed payment, role loss and another tenant. Verify exactly one ledger `purchase`, append-only audit, plan downgrade/period expiry preserving purchased credits, and no card or PII in telemetry. Cover EN/AR totals, receipt status and who can see order history.
- Release gates: payment provider and merchant account approval, terms, receipt handling, currency/tax and refund decisions, confirmed economic idempotency keys, security review and explicit enablement. No live processor calls, charge, refund, payment disclosure or changes in this PR.

## Sources checked 2026-12-10

- [Rankdar public pack and pricing description](https://rankdar.com/), [Rankdar terms](https://rankdar.com/terms).
- [Stripe webhook docs](https://docs.stripe.com/webhooks), [Stripe fulfillment sequence](https://docs.stripe.com/checkout/fulfillment?ui=elements), examples of signature verification and replay-safe fulfillment, not a provider selection.
- [Rasad ledger ADR](../../adr/ADR-005-credit-ledger-math.md).
