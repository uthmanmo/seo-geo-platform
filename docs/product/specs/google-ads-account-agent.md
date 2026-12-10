# Google Ads account diagnostic agent

## Owner decision required before coding

Status: HELD. Recommend deferring to stay within the v1 ad-management non-goal. If pursued later, approve a read-only diagnostics pilot for a single verified account. No agent may execute changes, write to an ad account, or commit spend. Separate from the [advertising research suite](advertising-suite.md).

## Reference and proposed slice

Rankdar advertises daily account reads and prioritized checks such as disapproved ads and search terms with spend and no conversion. Its privacy notice says their broader `adwords` permission is used only to read. Google distinguishes developer token access levels and permissible uses. A wide scope is not authorization for changes. Do not copy counts, billing claims or account requirements from another product.

## If approved later

- Require a workspace admin to select one account from a verified authorized identity. Bind report source, account, workspace, time zone, currency, report window, attribution configuration and a pinned check version. Encrypt tokens with versioned workspace context. Accept only a fixed query allowlist and bounded ranges; no mutation adapter, general Ads API client for end-users or terminal passthrough.
- Start on synthetic fixtures with checks for reported ad disapproval and spend with no recorded conversion, conditioned on sufficient baseline and completed attribution window. Label conversion lag, credit adjustments and missing/partial data. Record a reviewable finding with rule, evidence and suggested manual investigation; never imply profitability or tell the agent to change bids. No scheduled Google calls until separately approved.
- Acceptance: cross-tenant account selection, blocked permission, mixed currencies, delayed conversions, blank vs zero, revoked token and partial windows. Verify only allowed reporting methods in all call traces. Require approved test identity, policy review, viable token access, retention and cost before external work, and keep the flag false. No Ads credentials, apps, spends or writes here.

## Sources checked 2026-12-10

- [Rankdar public Ads Agent description](https://rankdar.com/), [Rankdar privacy notice](https://rankdar.com/privacy).
- [Google Ads API access levels and permissible use](https://developers.google.com/google-ads/api/docs/api-policy/access-levels), [Google Ads developer policies](https://support.google.com/adspolicy/answer/6169371?hl=en).
