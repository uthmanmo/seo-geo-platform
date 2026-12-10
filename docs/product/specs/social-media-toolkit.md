# Social media toolkit

## Owner decision required before coding

Status: HELD. The PRD excludes v1 auto-publishing. Recommend no platform integrations now. If the owner wants to pursue the gap, pick between an editorial-only draft workspace and a later, separately approved read-only reporting pilot for one platform. Neither is an approval to post.

## Reference and scope

Semrush documents Social Poster, Tracker, Analytics and Content Insights, with limits by plan. These are distinct capabilities. Read access on one social platform does not prove publication or metrics rights on another. For example, Instagram's documentation ties publishing to professional account types and permissions, and LinkedIn offers a separate Community Management API.

## If approved later

- Draft-only slice: authorized workspace member creates a campaign entry and drafts channel-appropriate text from existing workspace notes, marks it ready for human review, then copies or downloads it. Store workspace ID, campaign, platform label, locale, draft revision, author and review state. No connected accounts, images copied from external sites, scheduling, DMs, engagement automation, provider/AI calls or implied publish.
- Read-only pilot: use one documented API and scope only after access review, external authority, data-retention terms and regional availability are checked. Store platform-specific aggregate metrics with units, time zone, window and coverage; keep different platforms separate. Never infer zero from permission loss. Keep author identities, private messages and audience-level raw data out of the store.
- Acceptance: tenant-bound role tests, separate draft and review states, manual export only, native EN/AR copy, and a mock network harness proving no outbound writes. For analytics verify timestamps, revoked access, scope mismatch, stale state and platform metric semantics. No live review/application until approved. No plan packaging or price assumed.

## Sources checked 2026-12-10

- [Semrush Social Toolkit plans and limits](https://www.semrush.com/kb/1544-social-toolkit-pricing-and-plans), [LinkedIn Community Management API](https://developer.linkedin.com/product-catalog/marketing/community-management-api), [Instagram content publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing).
