import {
  buildAuditReportPreview,
  type AuditReportSnapshot,
} from "./audit-report-preview.fixture.js";

// Synthetic HTML copy only. Not catalog strings, customer copy or an export template.
const copy = {
  ar: {
    title: "معاينة تقرير تدقيق تجريبي",
    pages: "الصفحات التي فُحصت",
    findings: "إجمالي النتائج",
    date: "وقت رصد النتائج",
    no_data: "لا توجد بيانات تدقيق للعرض.",
    invalid_snapshot: "بيانات التدقيق غير صالحة للعرض.",
    partial_details: "الإجماليات معروضة، لكن تفاصيل النتائج غير كاملة.",
  },
  en: {
    title: "Synthetic audit report preview",
    pages: "Pages checked",
    findings: "Total findings",
    date: "Observed at",
    no_data: "No audit data to show.",
    invalid_snapshot: "This audit snapshot is invalid.",
    partial_details: "Totals are shown, but finding details are incomplete.",
  },
};

/** A local visual fixture from typed synthetic input. No route, export or user-authored strings. */
export function renderAuditReportLayoutFixture(
  locale: "ar" | "en",
  snapshot: AuditReportSnapshot | null,
) {
  const report = buildAuditReportPreview(locale, snapshot);
  const t = copy[locale];
  let main: string;
  if (report.coverage === "complete" || report.coverage === "partial_details") {
    const iso = report.observedAt;
    main = `${report.coverage === "partial_details" ? `<p role="note">${t.partial_details}</p>` : ""}<dl>
      <div><dt>${t.pages}</dt><dd><bdi dir="ltr">${String(report.pagesChecked)}</bdi></dd></div>
      <div><dt>${t.findings}</dt><dd><bdi dir="ltr">${String(report.totalFindings)}</bdi></dd></div>
      <div><dt>${t.date}</dt><dd><bdi dir="ltr"><time datetime="${iso}">${iso}</time></bdi></dd></div>
    </dl>`;
  } else {
    main = `<p role="note">${t[report.coverage]}</p>`;
  }
  return `<!doctype html><html lang="${locale}" dir="${report.direction}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t.title}</title><style>
    *{box-sizing:border-box}body{margin:0;background:#f5f6f8;color:#172033;font:17px/1.7 system-ui,"Noto Sans Arabic",sans-serif}
    main{max-inline-size:650px;margin:32px auto;padding:28px;background:#fff;border:1px solid #d5dbe5;border-radius:14px}
    h1{font-size:28px;line-height:1.5;margin:0 0 18px}p{margin:0 0 15px;padding:8px 12px;background:#edf1f6}
    dl{margin:0}dl>div{padding:10px 0;border-block-start:1px solid #d5dbe5}dd{margin:0;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
    @media(max-width:720px){main{margin:16px;padding:20px}}
  </style></head><body><main><h1>${t.title}</h1>${main}</main></body></html>`;
}
