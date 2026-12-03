import { formatPlural } from "@seo-geo/i18n";

export interface TrialApiView {
  /** Days remaining as returned by the API. Do not add or subtract. */
  daysLeft: number;
  /** Credits remaining, already formatted by the API. */
  remainingLabel: string;
  ended: boolean;
  limited: boolean;
}

/** Fills an ICU plural day label. The count is displayed, not recalculated. */
export function fillTrialDays(template: string, daysLeft: number, locale: "ar" | "en"): string {
  const start = template.indexOf("{");
  if (start < 0) return template;
  return template.slice(0, start) + formatPlural(template.slice(start), daysLeft, locale);
}
