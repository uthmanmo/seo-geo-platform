# Pricing and metering model comparison (research, 2026-12-09)

Status: research only. Nothing in code or on the pricing page changes from this document. Owner question (WhatsApp, Dec 9 11:49): is our unified credits system the best and cheapest model, compared with Semrush, Ahrefs and others?

Prices below were read from public pages on 2026-12-09, in USD, monthly billing unless stated. Items marked UNVERIFIED come from third-party pages or are my inference. "Cheapest" is meant for the customer and for us (margin), and they pull in opposite directions, so both are shown.

## 1. What each vendor publishes

| Model | What the customer sees | Source |
| --- | --- | --- |
| (a) Ours: unified credits | Basic $29 / 1,000, Pro $79 / 5,000, Agency $199 / 20,000 credits. Page or keyword 1, competitor report 10, AI check 10 (15 premium), tracking run 5 (8 premium). Monthly reset, purchased credits never zeroed. | `ai-visibility-credit-config.md` (internal) |
| (b) Semrush: plan limits plus toolkit add-ons | No credits. Each plan lists limits (websites, keywords, crawl pages). SEO plan $139. Semrush One Starter $199 (50 AI prompts, 500 keywords), Pro+ $299 (100 prompts, 1,500 keywords), Advanced $549 (200 prompts, 5,000 keywords). Specialist toolkits added or removed at any time. Free tier: 10 reports per day. | https://www.semrush.com/prices/ and https://www.semrush.com/kb/1011-subscriptions (plan names and limits). Prompt counts and the stand-alone AI Visibility Toolkit ($99, 25 daily prompts, 50 extra prompts for $60) are from a third party, UNVERIFIED: https://adtestbench.com/tools/semrush/pricing/ and https://www.limelightdigital.co.uk/semrush-pricing/ |
| (c) Ahrefs: credits on low tiers, fair use on high tiers | Lite $129 with 1,000 credits per user, 150 AI prompt checks. Standard $249 and Advanced $449 have no credit cap (fair use, throttled if abusive). Starter $29 is credit based. Brand Radar add-on style pricing: $50 per month for about 100 prompts daily on 2 platforms, $100 for +7,000 checks with overage $0.015 per check, $250 for +25,000 checks with overage $0.010. Rank Tracker and Site Audit do not use credits. | https://ahrefs.com/pricing , https://help.ahrefs.com/en/articles/9734884-what-is-the-difference-between-credit-based-plans-and-unlimited-credit-plans , https://ahrefs.com/faq , https://help.ahrefs.com/en/articles/6061658-what-actions-consume-credits |
| (d1) Per-prompt quota plus credit top-ups (OtterlyAI) | Lite $29: 20 prompts on 3 engines, 2,000 credits. Standard $189: 160 prompts, 15,000 credits. Premium $489: 535 prompts. Customer picks 3 to 7 engines. Credit top-ups add prompts. Credits are 1 per prompt per engine per check (inferred from 20 x 3 x 30 = 1,800 of 2,000, UNVERIFIED). | https://www.globenewswire.com/news-release/2026/11/10/3399428/0/en/otterlyai-ai-search-analytics-from-29-a-month-now-with-only-the-ai-engines-of-your-choice.html |
| (d2) Pure quota (Peec AI, SE Visible) | Peec Starter $95: 50 prompts, 3 models, daily. SE Visible Basic $89 ($71 yearly): 75 prompts, about 11,250 answers a month. Fixed price, fixed prompts. | https://peec.ai/pricing , https://visible.seranking.com/pricing/ |
| (d3) Pay as you go (SE Ranking API wallet) | $50 wallet top-up, per-call credits, wallet credits do not expire. Sold to developers, not SMB end users. | https://seranking.com/api-pricing.html , https://seranking.com/faq.html |

Notes: Semrush restructured in late 2025 from Pro/Guru/Business to Starter/Pro+/Advanced (third-party tracker, UNVERIFIED: https://pricingsaas.com/companies/semrush/diffs/2025Q4). Ahrefs says that current Standard and higher plans are unlimited fair use and credit caps only remain on legacy plans, Starter and Lite (official help page above). So the largest SEO vendor moved away from credits at the tiers our Pro and Agency compete with.

## 2. Scoring against the owner's criteria

Scale 1 (bad) to 5 (good). This is my judgment, not measured.

| Criterion | (a) Our credits | (b) Semrush limits | (c) Ahrefs | (d1) Quota plus credits | (d2) Pure quota |
| --- | --- | --- | --- | --- | --- |
| Customer simplicity | 2 (must convert credits to actions) | 4 | 3 | 4 | 5 |
| Cost control for us (ADR-016 search costs) | 5 (every call debits) | 3 (fixed caps, heavy users cost more) | 2 at fair-use tiers | 4 | 4 (caps fix the cost) |
| Margin predictability | 4 | 3 | 2 | 4 | 4 |
| Abuse risk | low (ledger) | medium (needs rate limits) | medium (fair use is a policy, not a number) | low | low to medium |
| Fit for Arabic-first SMB | 2 to 3 (abstract unit, but top-ups suit uneven budgets) | 4 | 3 | 4 | 5 |
| Customer sees what they pay for | 2 | 4 | 3 | 4 | 5 |

Why credits scores low on simplicity: a customer on Pro must work out that 30 prompts on 3 engines weekly eats about 1,900 credits a month (below) before they know what is left for audits. Every AI-visibility competitor above sells prompts, not credits, except Otterly, which sells both.

## 3. Our numbers (UNVERIFIED cost basis)

Cost per tracking run from the config doc: $0.0107 to $0.0257 with 1 search (assumed 3,000 input and 800 output tokens, list prices, not measured). Weeks per month 4.33.

| Plan | Max tracking, prompts x engines x 4.33 runs | Credits used at 5 each | Share of monthly credits | Revenue those credits stand for | API cost range | 
| --- | --- | --- | --- | --- | --- |
| Pro $79 (5,000) | 30 x 3 = 90 -> 390 runs | 1,950 | 39% | $30.8 | $4.2 to $10.0 |
| Agency $199 (20,000) | 150 x 5 = 750 -> 3,248 runs | 16,238 | 81% | $161.6 | $34.8 to $83.5 |

Findings:
1. At full use, Agency tracking leaves 19% of credits (3,762) for everything else. A customer who tracks the full 150 prompts has almost no credits for audits or reports. Either the Agency credit pool is too small for its prompt limit, or the prompt limit is not meant to be fully used. This is a plan design gap in the current model.
2. Per run we charge $0.079 on Pro (5 credits x $0.0158) while OtterlyAI Lite works out to about $0.0145 per prompt-engine-check (29 / 2,000 credits, inferred, UNVERIFIED), and Ahrefs lists overage at $0.010 to $0.015 per check. Those vendors check daily, we check weekly, so per month our customer still pays more per prompt tracked. The competitor prices are below our worst-case API cost ($0.0257), so either they use cheaper data paths or they accept thin margins. Not verified.
3. A fixed quota gives the same worst-case cost as credits, because the cap is the same number. Credits do not add cost safety when the AI features already have hard caps (1 search per run, prompt and engine limits per plan). They add safety only for manual checks, which are unbounded without a debit.

## 4. Recommendation

Credits stay the right unit for the work that varies from customer to customer: manual AI checks, competitor reports, one-off page and keyword work, and top-ups. Credits are not the best way to sell scheduled AI tracking.

Proposed hybrid (decision for the owner, nothing changed yet):
1. Show scheduled AI tracking as a plan quota in the unit the market uses: "30 tracked prompts on 3 engines, weekly" (Pro), "150 prompts on 5 engines, weekly" (Agency). It does not debit credits. The hard caps keep the cost bounded: about $4 to $10 a month on Pro (5% to 13% of $79), and about $35 to $84 on Agency (17% to 42% of $199), on unverified cost numbers.
2. Keep credits for manual checks (10 or 15), reports, audits and top-ups. Credit pools stay as they are (1,000 / 5,000 / 20,000), and Agency no longer risks being drained by tracking.
3. Allow extra tracked prompts as a credit top-up or add-on, like OtterlyAI. Price it from measured cost after the first real usage, not before.
4. Keep "purchased credits never zeroed, monthly allowance expires".
5. Tracking quota that is unused is not carried over. Cost and abuse risk stay flat.

If the owner prefers to keep pure credits: lower the Agency prompt limit or raise its pool, since a fully used Agency plan has about 3,700 credits left for everything else (finding 1).

Rejected: pay as you go as the main model (unpredictable bills for SMB customers, weak margin predictability for monthly revenue); Semrush-style limits only (no way to charge for the expensive, variable AI checks); Ahrefs-style fair use (needs a heavy-user policy and throttling, and our AI calls cost real money per use).

Fit for Arabic-first SMB customers: unverified, no market data gathered here. My judgment is that a fixed monthly price and a visible prompt count are easier to explain in Arabic than "credits", and that the pricing page should show every credit cost as an action ("تحقق واحد") and not a number alone. Any new copy needs the usual Arabic native review.

## 5. UNVERIFIED and open

- All API cost figures: assumptions from the config doc, not measured. Margins to be rechecked after real usage.
- Semrush prompt counts and add-on prices, Otterly credit meaning, third-party price trackers.
- Ahrefs "check" definition and whether $0.010 to $0.015 overage is a comparable unit to our "run".
- Exchange rate and local-currency pricing for Saudi customers: not researched.
- Whether competitors use scraping or APIs for answers, which explains the lower unit prices: not verified.
