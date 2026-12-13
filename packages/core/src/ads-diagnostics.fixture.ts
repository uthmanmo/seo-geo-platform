interface Scope {
  workspaceId: string;
  accountId: string;
  revision: number;
  currency: string;
  timeZone: string;
  window: string;
}
interface Row {
  currency: string;
  approval: string;
  spendMicros: number | null;
  conversions: number | null;
  baseline: string;
  adjustment: string;
}
interface Report extends Scope {
  access: "allowed" | "revoked" | "blocked";
  coverage: "complete" | "partial";
  attribution: "settled" | "pending";
  row: Row | null;
}
type Finding =
  | { rule: "reported_disapproval" }
  | {
      rule: "spend_with_no_recorded_conversion";
      spendMicros: number;
      conversions: 0;
      currency: string;
    };

/** Pure fictional evidence classifier only. Scope, settings and access are synthetic inputs. */
export function readFictionalAdsDiagnostics(scope: Scope, report: Report) {
  const { workspaceId, accountId, revision, currency, timeZone, window } = scope;
  if (
    !workspaceId ||
    !accountId ||
    !currency ||
    !timeZone ||
    !window ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    workspaceId !== report.workspaceId ||
    accountId !== report.accountId ||
    revision !== report.revision ||
    currency !== report.currency ||
    timeZone !== report.timeZone ||
    window !== report.window
  )
    return { status: "mismatch" } as const;
  if (report.access !== "allowed")
    return { status: report.access === "revoked" ? "revoked" : "blocked" } as const;
  if (report.coverage !== "complete") return { status: "partial" } as const;
  const row = report.row;
  if (!row) return { status: "missing" } as const;
  if (
    row.currency !== currency ||
    (row.spendMicros !== null && (!Number.isSafeInteger(row.spendMicros) || row.spendMicros < 0)) ||
    (row.conversions !== null && (!Number.isFinite(row.conversions) || row.conversions < 0))
  )
    return { status: "invalid" } as const;
  const findings: Finding[] = [];
  if (row.approval === "disapproved") findings.push({ rule: "reported_disapproval" });
  if (report.attribution !== "settled") return { status: "conversion_lag", findings } as const;
  if (
    row.baseline === "sufficient" &&
    row.adjustment === "none" &&
    row.spendMicros !== null &&
    row.spendMicros > 0 &&
    row.conversions === 0
  ) {
    findings.push({
      rule: "spend_with_no_recorded_conversion",
      spendMicros: row.spendMicros,
      conversions: 0,
      currency,
    });
  }
  return { status: "ready", source: "fictional_fixture", findings } as const;
}
