import { z } from "zod";
import { buildGscReportRequest } from "./report-request.ts";

const row = z.object({
  keys: z.tuple([z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  clicks: z.number().int().nonnegative(),
});
const report = z.object({
  rows: z.array(row).max(31).default([]),
  responseAggregationType: z.literal("byPage"),
  metadata: z.object({}).strict().optional(),
});

/** Offline decoding only. The supplied body must belong to the exact request described by scope. */
export function decodeGscReport(scope: Parameters<typeof buildGscReportRequest>[0], body: unknown) {
  const unsupported = { status: "unsupported" } as const;
  const request = buildGscReportRequest(scope);
  if (!request) return unsupported;
  const parsed = report.safeParse(body);
  if (!parsed.success || parsed.data.rows.length > request.body.rowLimit) return unsupported;
  const rows = [];
  const seen = new Set<string>();
  for (const {
    keys: [day],
    clicks,
  } of parsed.data.rows) {
    const at = Date.parse(day);
    if (
      !Number.isFinite(at) ||
      new Date(at).toISOString().slice(0, 10) !== day ||
      day < scope.from ||
      day > scope.through ||
      seen.has(day)
    ) {
      return unsupported;
    }
    seen.add(day);
    rows.push({ day, clicks });
  }
  rows.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  return {
    status: "decoded",
    timezone: request.sourceTimezone,
    quality: rows.length === request.body.rowLimit ? "complete" : "partial",
    rows,
  } as const;
}
