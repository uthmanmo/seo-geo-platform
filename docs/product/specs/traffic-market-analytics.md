# Traffic and market analytics

## Owner decision required before coding

Status: HELD. The PRD rules out traffic estimates without a credible source. Recommend keeping the product on verified first-party analytics for now. The decision is whether to evaluate a future paid dataset against a written evidence bar. No vendor trial, purchase, integration or customer promise is authorized.

## Reference and options

Semrush describes traffic intelligence built from third-party clickstream panels plus proprietary data and modeling. This is not GA4 measurement. A competing estimate would require lawful, contractually redistributable inputs and evidence that the model works in the countries, devices and site sizes Rasad serves. GSC and GA4 do not supply third-party site traffic.

1. Keep verified own-site totals and observed ranking metrics. This meets the initial analytics need without presenting estimated visits.
2. Evaluate an authorized provider in a separate review. Require a published methodology, country/device coverage for Saudi Arabia and target Arabic markets, observation recency, error measurements across site-size bands, commercial rights, privacy and hosting terms, and unit economics. Do not define acceptance thresholds after seeing results. Reject sources with only unsupported point estimates or unverified distribution rights.

## If approved later

- Start with banded estimates and trends only, limited to eligible datasets. Define `workspace/site_or_domain/provider/market/device/interval/model_version` as the data grain; include estimate range, coverage, observation time, applicable license and quality state. Separate estimated traffic from first-party reporting. An uncovered segment returns not available, not zero or an extrapolation.
- Require a holdout validation plan using opted-in first-party cohorts, bias checks by market/site size, error and suppression thresholds accepted in advance, licensed fixtures, RLS isolation, and proof that UI/CSV never remove uncertainty labels. Cache within contract terms; no scraping or acquisition of user-level browsing events.
- Release blocker: owner approval of source, cost, term, data rights, methodology and copy. No fallback provider automatically added. Copy for native review: Traffic estimate / تقدير الزيارات; Insufficient coverage / تغطية غير كافية.

## Sources checked 2026-12-10

- [Semrush traffic methodology](https://www.semrush.com/kb/1211-how-semrush-turns-traffic-data-into-traffic-intelligence), [traffic estimates and Google Analytics](https://www.semrush.com/kb/924-traffic-and-market-vs-google-analytics).
- [Rasad PRD, goals and non-goals](../prd.md#2-goals--non-goals).
