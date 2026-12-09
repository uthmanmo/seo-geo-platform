# AI visibility credits: config table (owner-approved Dec 8, 2026 20:07)

Status: copy only. Pricing and credits pages show these numbers. Nothing enforces them yet: the
AI-visibility build (provider layer, scheduler, ledger charges) applies them in code.

## Owner decisions (WhatsApp, Dec 8 20:04 and 20:07, relayed by the main agent)

| Item | Value |
| --- | --- |
| Manual check | 3 runs of one prompt on one engine, shown as "mentioned in N of 3" |
| Manual check price | 10 credits (standard engines), 16 credits (premium-class engine) |
| Scheduled tracking run | 5 credits per prompt, per engine, per run (standard), 8 (premium class) |
| Tracking cadence | weekly; daily later as a separate add-on |
| Search cap | 1 web search per run, enforced in the provider layer |
| Basic | no AI visibility |
| Pro | up to 30 prompts, 3 engines |
| Agency | up to 150 prompts, 5 engines |

The owner's condition: credit consumption must match plan prices and real API costs and leave a profit on every
plan. Which engines are "premium class" is decided from measured cost after the first real usage. Until then
the 5/8 and 10/15 values are placeholders in one config table.

## Margin check (UNVERIFIED, assumptions not yet measured)

Assumptions: 3,000 input and 800 output tokens per run, published list prices, no payment fees, no refunds,
plan fully used. Cost per run: 0.0107 to 0.0257 USD with 1 search, 0.031 to 0.0537 USD with 3 searches.
Revenue per credit: Basic 0.029, Pro 0.0158, Agency 0.00995 USD.

| Case | Basic | Pro | Agency |
| --- | --- | --- | --- |
| Tracking run, 5 credits, 1 search, cheapest / worst engine | 93% / 82% | 86% / 67% | 78% / 48% |
| Tracking run, 8 credits, 3 searches, worst engine | 77% | 58% | 33% |
| Check, 10 credits, 3 runs, 1 search, cheapest / worst | 89% / 73% | 80% / 51% | 68% / 23% |
| Check, 10 credits, 3 runs, 3 searches, worst (loses money, so the 1-search cap is a condition) | 44% | -2% | -62% |

Replace these with measured numbers after the first real API usage (needs an owner-provided key).

## Not done here

No enforcement, no migration, no provider calls. Plan prompt and engine limits are shown as copy only.
