type ReportLocale = "ar" | "en";

export interface AuditReportSnapshot {
  finishedAt: Date;
  pagesChecked: number;
  totalFindings: number;
  detailsTruncated: boolean;
}

interface PreviewBase {
  locale: ReportLocale;
  direction: "ltr" | "rtl";
}

export type AuditReportPreview = PreviewBase &
  (
    | { coverage: "no_data" | "invalid_snapshot" }
    | {
        coverage: "complete" | "partial_details";
        origin: "saved_audit";
        observedAt: string;
        pagesChecked: number;
        totalFindings: number;
      }
  );

const count = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;

/** A pure, unmounted model for a preview of an already authorized completed audit. */
export function buildAuditReportPreview(
  locale: ReportLocale,
  snapshot: AuditReportSnapshot | null,
): AuditReportPreview {
  const base: PreviewBase = { locale, direction: locale === "ar" ? "rtl" : "ltr" };
  if (snapshot === null) return { ...base, coverage: "no_data" };
  const { pagesChecked, totalFindings, detailsTruncated, finishedAt } = snapshot;
  if (!count(pagesChecked) || !count(totalFindings) || !Number.isFinite(finishedAt.getTime())) {
    return { ...base, coverage: "invalid_snapshot" };
  }
  return {
    ...base,
    coverage: detailsTruncated ? "partial_details" : "complete",
    origin: "saved_audit",
    observedAt: finishedAt.toISOString(),
    pagesChecked,
    totalFindings,
  };
}
