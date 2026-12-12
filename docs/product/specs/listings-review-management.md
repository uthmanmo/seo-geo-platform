# Listings and review management

## Roadmap decision

Status: M6 ROADMAP. The owner added review management. The first slice is a local listing checklist and human-reviewed draft replies; no multi-directory automation, provider writes or public replies are authorized. See the [owner decision](../owner-decisions-2026-12-10-local-social-ads.md).

## Reference and scope

Semrush's Local API documentation describes listed locations, listing statuses and review management. Google's Business Profile API has its own access and account requirements, and the review API distinguishes reading reviews from posting replies. Directory geography, partner rights, customer-account access, retention, privacy and cost are release gates. Do not infer that API capability gives consent or operating authority.

## M6 planning scope

- Local checklist tracks workspace/site, verified business location and directory URL supplied by the user, manually checked contact and hours, source/checked time and mismatch flags. It never pushes listings or guesses the correct phone/hours. Manual source remains distinct from provider-verified state.
- Draft-only replies never request private details or reveal user records. Keep staff access limited to the tenant's assigned locations. Separate written draft, reviewed, copied and user-reported sent. No auto-publish, automated review solicitation, incentives or request to suppress reviews.
- Acceptance: location mapping and cross-tenant access, synthetic mismatch/resolution states, withheld or redacted reviewer details, proof no credentials or recipient information appear in exports, and proof no write calls are possible. A future read-only provider requires reviewed scopes, retention terms and owner setup approval. Sending or changing listings stays explicitly out of scope.

## Sources checked 2026-12-10

- [Semrush listing management API](https://developer.semrush.com/api/v4/local/listing-management/), [Semrush review management API](https://developer.semrush.com/api/v4/local/review-management/), [Google Business Profile API setup](https://developers.google.com/my-business/content/basic-setup), [Google review data](https://developers.google.com/my-business/content/review-data).

## First local implementation

The December 12 go-ahead moves only the fictional local checklist and unsent draft review into implementation. The core fixture keeps manual checklist observations separate from provider verification and binds draft review to the exact revision. Rewriting the draft returns it to unreviewed. The sample replies accept no customer or reviewer text. This local slice has no screen or storage and does not change the roadmap for Google Business Profile or any deferred module.
