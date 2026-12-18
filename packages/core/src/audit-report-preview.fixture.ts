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

const count = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** A pure, unmounted model for a preview of an already authorized completed audit. */
export function buildAuditReportPreview(
  locale: ReportLocale,
  snapshot: unknown,
): AuditReportPreview {
  const base: PreviewBase = { locale, direction: locale === "ar" ? "rtl" : "ltr" };
  if (snapshot === null) return { ...base, coverage: "no_data" };
  const invalid = { ...base, coverage: "invalid_snapshot" } as const;
  if (
    typeof snapshot !== "object" ||
    !("pagesChecked" in snapshot) ||
    !("totalFindings" in snapshot) ||
    !("detailsTruncated" in snapshot) ||
    !("finishedAt" in snapshot)
  )
    return invalid;
  const { pagesChecked, totalFindings, detailsTruncated, finishedAt } = snapshot;
  if (
    !count(pagesChecked) ||
    !count(totalFindings) ||
    typeof detailsTruncated !== "boolean" ||
    !(finishedAt instanceof Date) ||
    !Number.isFinite(finishedAt.getTime())
  )
    return invalid;
  return {
    ...base,
    coverage: detailsTruncated ? "partial_details" : "complete",
    origin: "saved_audit",
    observedAt: finishedAt.toISOString(),
    pagesChecked,
    totalFindings,
  };
}
