import { buildAuditReport } from "@seo-geo/core/audit-report";
import { translate } from "@seo-geo/i18n";
import {
  AuditSummary,
  FixFirst,
  SeverityStrip,
} from "../app/[locale]/(app)/w/[ws]/sites/[siteId]/audit/audit-results";
import type { AppLocale } from "../lib/locale";

// Local fixtures only. These reserved URLs are never fetched or exposed as report links.
const report = buildAuditReport(
  [
    { url: "https://example.com/", code: "title_missing" },
    { url: "https://example.com/menu", code: "title_missing" },
    { url: "https://example.com/hours", code: "noindex" },
    { url: "https://example.com/menu", code: "h1_missing" },
    { url: "https://example.com/contact", code: "description_missing" },
    { url: "https://example.com/", code: "hreflang_no_x_default" },
  ],
  { sampleSize: 0 },
);

export function SampleAudit({ lang }: { lang: AppLocale }) {
  const t = (key: string) => translate(lang, key);
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AuditSummary
        t={t}
        fmt={String}
        report={report}
        pagesChecked={8}
        total={report.totalFindings}
        extra={null}
      />
      <SeverityStrip t={t} fmt={String} report={report} />
      <FixFirst t={t} fmt={String} report={report} />
      <p className="m-0 rounded-prism-input border border-prism-border p-3 text-sm text-prism-muted">
        {t("marketing.homeV3.sample.ai")}
      </p>
    </div>
  );
}
