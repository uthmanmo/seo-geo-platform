# Customer usage view: design (2026-12-09)

Owner requirement (WhatsApp 2026-12-09 12:26): the customer must understand how the subscription money and credits are drawn, like professional sites do. This is the design for the page. It extends the existing Credits page (`/[locale]/w/[ws]/credits`). The UI PR stays held for the owner (screenshots EN and AR, wide and narrow).

Rules from the owner that shape it: purchased credits are never zeroed, only the unused monthly allowance expires; scheduled AI tracking is a plan quota and uses no credits; the customer never sees an engine name or the "may differ from ChatGPT" note; plain Arabic and English.

## What the customer sees, top to bottom

1. **Your credits now.** One number: credits you can use today. Under it, two lines that add up to it:
   - "From this month's plan: N" (the unused part of the monthly allowance)
   - "Credits you bought: N, kept until you use them" (never expire)
   If there are credits held by a running action, one more line: "Held by running actions: N" (returned if the action fails).
2. **This month's plan allowance.** "Your plan gives N credits each month. Used: U. Left: L." A plain bar. One sentence: "Unused plan credits end on {date} and do not carry over. Credits you bought are not affected." The date is the reset date (first day of next month, UTC).
3. **Where the credits went this month.** A table: action (AI visibility check, Site audit, Other), credits used. Total. Refunded credits are shown as their own line ("Returned to you"), so used = spent minus returned.
4. **Scheduled AI tracking.** "Included in your plan. It does not use credits." Prompts tracked: X of Y. Engines: X of Y (counts only, no names). "Resets on {date}." If the plan has no tracking: "Not included in your plan." If the plan is unknown: the block is hidden.
5. **History.** Newest first, last 50 items. Each row: date, what it was (plain words), change in credits (+ or -), and a status where it matters ("Returned", "Partly returned", "Held"). Rows: plan credits added, credits bought, an action charge, a refund or release, plan credits that ended, a support adjustment.

## Wording rules

- Say "credits", "plan", "this month". No "ledger", "reservation", "commit", "idempotency".
- No engine, model or provider names anywhere. The word "premium" appears only as "advanced check" if at all; this first version shows the action name, not the class.
- Every number on the page is read from the ledger or the quota log. No invented figures, no estimates. If a read fails the section shows "We couldn't load this right now. Your credits are safe." and no number.
- Arabic: numerals follow the user's numbering setting (existing `readNumbering`). Layout is logical CSS (RTL safe).

## Data (all read-only, no schema change)

| Shown | Source |
| --- | --- |
| Credits now | `credit_balance()` (existing) |
| Held by running actions | open rows in `credit_reservations` (existing `reservedTotal`) |
| Plan allowance, used, left | this period's grant row `monthly:<period>:grant`, minus what was spent since it (the same bucket rule as month-end expiry, `Ledger.expirePeriod`) |
| Credits you bought | balance minus the allowance left (the bucket model: usage draws the allowance first) |
| Used by action | reserve, release and refund rows of the period, grouped by the action prefix of the reserve key (`audit-run:` is a site audit, `check:` an AI visibility check, anything else Other) |
| Returned | release and refund rows of the period |
| History | the ledger rows, one item per action (a reserve with its commit, release or refund folded in) plus grants, purchases, expiries and adjustments |
| Tracking used vs limit | `AiQuota.usage` (slice 4) and the plan limits from `ai-quota.defaults.json` |
| Reset date | first day of the next calendar month, UTC |

The plan is not stored on the workspace (no billing yet, and a user-writable plan column would let a workspace set its own plan). The page infers the plan from this period's monthly grant amount against the configured plan allowances (`CREDITS_MONTHLY_<PLAN>`). If the grant matches no plan, the plan is unknown and the tracking block is hidden. Billing will replace this. UNVERIFIED: the inference is a stop-gap and is wrong if two plans ever share an allowance.

## Not in this version

- Per-prompt tracking detail, engine class, cost in money, invoices, buying credits, downloads.
- A monthly cap on AI checks (proposed in the profit guard doc, not decided).
- Pricing page copy. The existing line "Scheduled AI tracking: 5 credits per prompt..." on the Credits page is wrong under the hybrid model; the UI PR replaces it for this page and the owner approves it with the screenshots.

## Held for the owner

All of it: the page, the English and Arabic strings (en and ar keys only, other locales null, rows in `docs/reviews/arabic-review.csv`), and the screenshots.
