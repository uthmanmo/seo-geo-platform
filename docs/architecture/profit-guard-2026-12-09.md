# Profit guard: margin by plan and action (2026-12-09)

Owner requirement (WhatsApp 2026-12-09 12:26): every plan and every action must stay profitable. The guard is code: `packages/providers/src/answer-engine/profit-guard.ts`, inputs in `profit-guard.config.json`, test in `profit-guard.test.ts`. The test fails if any plan and action combination falls below the minimum margin at the worst-case cost, unless the cell is listed as waiting for an owner decision.

## Inputs (all UNVERIFIED until real usage is measured)

- Plan prices and credits: Basic $29 / 1,000, Pro $79 / 5,000, Agency $199 / 20,000. Credit value = price / credits (Pro $0.0158, Agency $0.00995).
- Worst-case cost per sample is the top of each cost class: standard $0.020, premium $0.035 (owner-approved class limits, `ai-engine-comparison-2026-12-09.md`). An engine above the class limit is not sold at these prices.
- Check = 3 samples, 10 credits standard, 15 premium. Scheduled tracking costs the plan, not credits (owner decision 12:10): the full quota used every week, at most 5 ISO weeks a month, standard engines only.
- Minimum margin: 30% gross. This is my proposal, the owner has not stated one.
- Payment fees: input exists, set to 0. Not verified, so every margin below is before payment fees.
- Not assessed: page, keyword and competitor-report actions (no cost input exists yet), purchased credit packs (their price is not defined), refunds, support cost. Basic has no AI visibility, so it has no AI cells.

## Result (before payment fees)

| Plan | Cell | Revenue | Worst-case cost | Margin | vs 30% |
| --- | --- | --- | --- | --- | --- |
| Pro | Check, standard (10 credits) | $0.158 | $0.060 | 62.0% | ok |
| Pro | Check, premium (15 credits) | $0.237 | $0.105 | 55.7% | ok |
| Pro | Plan worst case: full tracking quota plus every credit on standard checks | $79 | $39.0 | 50.6% | ok |
| Pro | Plan worst case: same with premium checks | $79 | $44.0 | 44.3% | ok |
| Agency | Check, standard (10 credits) | $0.0995 | $0.060 | 39.7% | ok |
| Agency | Check, premium (15 credits) | $0.1492 | $0.105 | 29.6% | WEAK, 0.4 points under |
| Agency | Plan worst case: full tracking quota plus every credit on standard checks | $199 | $195.0 | 2.0% | WEAK |
| Agency | Plan worst case: same with premium checks | $199 | $215.0 | -8.0% | LOSS |

Agency worst case, in numbers: full tracking is 150 prompts x 5 engines x 5 weeks x $0.020 = $75. If the customer also spends all 20,000 credits on standard checks, that is 2,000 checks x $0.060 = $120. Total $195 against $199. This is a stress case, not an expected one, but the owner asked that no combination loses money.

## Weak cells and options (owner chooses)

Cause: the Agency credit pool is large (20,000) and credits can be spent on AI checks without a limit, while tracking is already a fixed cost.

| Option | Agency, standard checks | Agency, premium checks | Effect |
| --- | --- | --- | --- |
| A. Cap AI checks per month: 600 on Agency (6,000 credits of 20,000) | 44.2% | 30.7% | Credits still usable for everything else. Pro needs no cap (44% at the worst case). |
| A2. Cap at 400 checks | 50.3% | 41.2% | Safer, tighter. |
| B. Raise Agency check price to 15 credits (standard) and 22 (premium) | 22% worst case (all credits) | still weak | Does not fix the plan-level case alone. |
| C. Cut Agency tracking quota from 150 to 100 prompts | 14.6% | negative | Not enough alone. Credits are the larger part of the cost. |

Recommendation: option A at 600 checks a month for Agency (premium class engines only count as checks too). It is the only option that keeps every Agency cell at or above 30% at the worst case. A cap needs a counter like the tracking quota (a monthly check counter) and a clear message to the customer; not built yet.

The three Agency cells stay listed in `acknowledgedBelowMinimum` so CI stays green and so any new weak cell still fails. When the owner picks an option, the config changes and the list is emptied. The test also fails if a listed cell becomes fine, so the list cannot go stale.

## UNVERIFIED

- All cost inputs: assumed token counts and list prices, not measured. See the margin check in `ai-visibility-credit-config.md`.
- The 30% floor. The 5-week bound. Payment fee at 0.
- Page, keyword and competitor-report costs: not in the guard.

## Update 2026-12-09 12:53: Agency cap chosen (400 checks a month)

The owner delegated the choice. Agency AI checks are capped at 400 a month (`maxAiChecksPerMonth` in `profit-guard.config.json`, enforced by `packages/config/ai-quota.defaults.json` `checks`; a test fails if the two differ).

| Cell | Before | With the cap |
| --- | --- | --- |
| Agency plan worst case, standard checks | 2.0% | 50.3% |
| Agency plan worst case, premium checks | -8% | 41.2% |
| Agency check, premium, taken alone | 29.6% | 29.6% (still 0.4 points under the 30% floor, owner-pending) |
| Pro (no cap) | 50.6% standard, 44.3% premium plan worst case | unchanged, all above 30% |

Basic has no AI checks. All numbers use UNVERIFIED costs and no payment fee. Option if the owner wants the last cell above the floor: price a premium check at 16 credits instead of 15 (about 34%). Not applied.

## Update 2026-12-09 13:10: premium check at 16 credits

The owner approved 16 credits for a premium check. Agency premium check alone: 34.0% (was 29.6%). Pro premium check: 58.5%. Plan worst cases are unchanged because the Agency cap is 400 checks a month. No cell is below the 30% floor and the owner-pending list is empty. Costs are still UNVERIFIED.
