# Content decline monitor

Status: APPROVED FOR BUILD (owner, Dec 10, 2026). Internal spec. Flag observed changes, not causes. No live monitoring or delivery until separately approved.

## Goal and evidence

Rankdar advertises a content monitor and writer reminders; its decay algorithm and eligibility could not be verified publicly. Rasad detects sustained declines in page-level Search Console evidence. Google's troubleshooting guidance distinguishes many causes and suggests comparing longer windows and seasonal periods. The feature must not infer a Google update, penalties or bad content from a decline alone.

- Read first-party GSC clicks/impressions per canonical page and source day, pinned search type and device/country filters. Compare the latest completed window to the preceding equal-length window. Show a same-period-prior-year comparison only if source coverage and lineage support it. No result for incomplete or conflicting data; missing dates aren't zeros. Avoid splitting totals into query/device slices when doing so changes the aggregation basis.
- Propose configurable comparison period, minimum baseline and evidence thresholds for change size and persistence, calibrated with synthetic patterns before any real use. Trigger only after all conditions pass. Store baseline/recent intervals, absolute and percent change (undefined when denominator is zero), observation coverage, version and explanation. Distinguish clicks falling with impressions stable versus both falling, without claiming causality.
- Report one tenant/site/page/revision case with first-observed time, last observed condition and open/acknowledged/recovered states. Re-evaluation is idempotent. Collapse identical alerts, support an undoable acknowledgment, highlight other potential checks without diagnosing a cause. Dashboard only; no email, auto edits or external analytics.

## Acceptance

- Synthetic fixtures: seasonality, sustained change, one noisy day, low counts, zero baseline, missing dates, redirects, switched property, calendar boundary, partial source coverage and authorized/unauthorized roles. Check no alert on incomplete data and no duplicate events on replay. Render explicit origins, dates and quality. Release needs GSC evidence, threshold/evaluation signoff, Arabic review and approved schedule; feature flag defaults off.

## Sources checked 2026-12-10

- [Rankdar public content-monitor description](https://rankdar.com/).
- [Google: debug traffic drops](https://developers.google.com/search/docs/monitor-debug/debugging-search-traffic-drops), [Search Engine Land: content decay overview](https://searchengineland.com/guide/content-decay).
