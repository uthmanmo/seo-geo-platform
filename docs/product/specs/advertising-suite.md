# Advertising research suite

## Owner decision

Status: FICTIONAL LOCAL WORK ONLY (owner, December 13, 2026). The discovery slice is unmounted manual competitor notes with fictional source and context. Authenticated performance reporting is not part of this suite slice. Ad campaign management is still a v1 non-goal. No account changes, publishing or media spend.

## Reference and scope

Semrush documents advertising research tools and tier-dependent AdClarity access. Provider-derived competitive intelligence is not the same as Google Ads account reporting. Google's API has developer-token access levels and permissible-use constraints; support for a particular use and quota must be checked before any pilot. This decision spec is for the suite, separate from the Rankdar-style Google Ads account agent decision.

## If approved later

- Manual notes: store tenant/site, domain, source link, observation date, capture context and user-entered note. Do not scrape ads or claim competitor bids, spend or outcomes. An automated data source would need redistribution rights, region coverage, quality and cost approval.
- Owned-account reader: workspace admin selects one verified account after an approved connection. Store only aggregate source report rows by workspace/account/day/currency/time zone, with campaign identifier if permitted. Channel/network, conversion attribution and lookback are part of the report shape. No budget recommendations from incomplete data; never combine metrics across different currencies or attribution definitions without disclosure.
- Acceptance: token and account scoping, cross-tenant RLS, provider-free fixtures for currency and delayed conversion handling, and zero writes in mock call traces. Creating campaigns, keyword edits, spend, bid changes, ad publishing or automated actions require separate owner-approved scope and review; no write adapter as a precaution in this work.

## Sources checked 2026-12-10

- [Semrush Advertising Toolkit](https://www.semrush.com/kb/801-advertising-toolkit), [Semrush plan boundaries](https://www.semrush.com/kb/1551-advertising-toolkit-pricing-and-plans), [Google Ads API access and permissible use](https://developers.google.com/google-ads/api/docs/api-policy/access-levels).
