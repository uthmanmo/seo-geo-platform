import { z } from "zod";

const named = (name: string) => z.object({ name: z.literal(name) });
const value = z.object({ value: z.string().max(40) });
const schema = z.object({
  dimensionHeaders: z.tuple([named("date")]),
  metricHeaders: z.tuple([named("sessions"), named("keyEvents")]),
  rowCount: z.number().int().min(0).max(31).default(0),
  rows: z
    .array(z.object({ dimensionValues: z.tuple([value]), metricValues: z.tuple([value, value]) }))
    .max(31)
    .default([]),
  metadata: z.object({
    timeZone: z.string().regex(/^[A-Za-z][A-Za-z0-9_+/-]{0,99}$/),
    subjectToThresholding: z.boolean().optional(),
    dataLossFromOtherRow: z.boolean().optional(),
    samplingMetadatas: z.array(z.object({})).max(1).optional(),
    dataTruncationReasons: z.array(z.string().max(100)).max(12).optional(),
    schemaRestrictionResponse: z
      .object({ activeMetricRestrictions: z.array(z.unknown()).max(12).optional() })
      .optional(),
    emptyReason: z.string().max(1024).optional(),
  }),
});

function epochDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith("0000-")) return NaN;
  const time = Date.parse(day);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day ? time : NaN;
}

/** Decode fixture data from the pinned GA4 shape. Never log the original response or return it to callers. */
export function decodeGa4Report(window: { from: string; through: string }, body: unknown) {
  const unsupported = { status: "unsupported" } as const;
  const days = (epochDay(window.through) - epochDay(window.from)) / 86_400_000 + 1;
  if (!Number.isInteger(days) || days < 1 || days > 31) return unsupported;
  const result = schema.safeParse(body);
  if (!result.success) return unsupported;
  const { rowCount, rows, metadata } = result.data;
  if (
    rowCount !== rows.length ||
    rowCount > days ||
    (metadata.emptyReason && rowCount !== 0) ||
    (metadata.schemaRestrictionResponse?.activeMetricRestrictions?.length ?? 0) > 0
  )
    return unsupported;
  try {
    new Intl.DateTimeFormat("en", { timeZone: metadata.timeZone });
  } catch {
    return unsupported;
  }
  const decoded = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const sourceDay = row.dimensionValues[0].value;
    const [{ value: sessions }, { value: events }] = row.metricValues;
    if (
      !/^\d{8}$/.test(sourceDay) ||
      !/^\d{1,16}$/.test(sessions) ||
      !/^\d+(?:\.\d+)?$/.test(events)
    )
      return unsupported;
    const day = `${sourceDay.slice(0, 4)}-${sourceDay.slice(4, 6)}-${sourceDay.slice(6)}`;
    if (
      !Number.isFinite(epochDay(day)) ||
      day < window.from ||
      day > window.through ||
      seen.has(day) ||
      !Number.isSafeInteger(Number(sessions)) ||
      Number(events) > Number.MAX_SAFE_INTEGER
    )
      return unsupported;
    seen.add(day);
    decoded.push({ day, sessions: Number(sessions), keyEvents: Number(events) });
  }
  const flags = [];
  if (metadata.samplingMetadatas?.length) flags.push("sampled");
  if (metadata.subjectToThresholding) flags.push("thresholded");
  if (metadata.dataLossFromOtherRow) flags.push("other_row");
  if (metadata.dataTruncationReasons?.length) flags.push("truncated");
  if (rows.length < days) flags.push("missing_days");
  return {
    status: "decoded",
    timezone: metadata.timeZone,
    quality: flags.length ? "partial" : "complete",
    flags,
    rows: decoded.sort((a, b) => a.day.localeCompare(b.day)),
  } as const;
}
