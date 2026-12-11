# Measurement methodology review

Staged English and Arabic page content, not mounted or published. Scope is limited to how to interpret existing audit evidence and distinguish it from sampled answers and first-party provider metrics. It does not claim those integrations are available.

| Claim | Evidence in this revision | Limit |
| --- | --- | --- |
| Audit reads returned HTML and directives within run limits. | `packages/core/src/audit-runner.ts` and `packages/core/src/html-audit.ts` | Not a browser rendering, external index check or ranking prediction. |
| Rank-independent counts and ring. | The audit page passes the stored pages-checked and full finding totals to `AuditSummary`. With complete finding details, the ring shows checked pages without a recorded high-severity finding out of all checked pages. When details are truncated, the page retains the two totals and labels the remaining details as partial. | For truncated details, the ring, affected-page count, and severity and area summaries are hidden. Severity labels are provisional. Neither the ring nor the totals describe unchecked pages or predict rankings. |
| Readiness differs from sampled answers. | `packages/core/src/ai-mentions.ts` detects mentions and citations within supplied samples. | Do not promise a universal rate, consumer-app equivalence or future citations. Any released chart needs its own denominator, sample count and provenance review. |
| Source observations are distinct. | `apps/web/lib/google-saved-report-service.ts` exposes source-specific fields. | A missing date is not zero. No provider status, connectivity or availability claim. |

Checked four responsive layouts at 390 and 1024 pixels in local Chromium and the two language accessibility tests. Arabic copy needs native review. Before mounting, check copy against the exact release build and any eligible source/metric coverage. No route, footer, SEO metadata, external call or deployment in this change.
