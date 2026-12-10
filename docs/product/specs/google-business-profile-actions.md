# Google Business Profile actions

## Owner decision required before coding

Status: HELD. Keep auto-publish off. Choose between deferral and an explicitly authorized, read-only performance pilot with offline recommendations. Manually written draft replies could be a later approved feature; sending replies, editing profile data and making posts remain outside scope.

## Reference and scope

Rankdar publicly describes Business Profile features and documents `business.manage` in its privacy notice. That scope can authorize changes even if a product only reads. Google's policies restrict customer account use to owned or authorized listings, and prohibit certain automated actions. Read-only product behavior does not narrow a token's provider-side capabilities. Consent, applicable API access, use, data retention and exit procedures must be reviewed before any connection. The broader multi-directory workflow is a [separate decision](listings-review-management.md).

## If approved later

- Workspace owner confirms an eligible authorized account and exactly one location per site. Store a tenant-scoped reference and encrypted credential context. Backend exposes only read operations, no generic proxy or raw tokens. User-visible messaging distinguishes permission granted by Google from Rasad's narrower behavior and offers an easy disconnect. Verify the offboarding process against policy before release; no automatic destructive cleanup is authorized here.
- Fetch only approved aggregate location performance metrics, with source dates, market and nullable results. Draft recommendations should cite that evidence or user-supplied facts, never invent opening hours or respond on a customer's behalf. No unreviewed caching of Google-supplied data, no reviewer identifiers or raw reviews in first slice.
- Acceptance: fixtures distinguish location mismatch, revoked consent, denied policy/permission, missing metrics and stop-use request. Verify role/RLS isolation and logs with no PII. Security review must show writes impossible through public endpoints, private jobs and provider interface. No Google app, real data request or feature enablement now.

## Sources checked 2026-12-10

- [Rankdar public features](https://rankdar.com/), [Rankdar privacy notice](https://rankdar.com/privacy).
- [Google Business Profile API policies](https://developers.google.com/my-business/content/policies).
