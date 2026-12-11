import { buildGa4ReportRequest, decodeGa4Report } from "@seo-geo/providers/ga4-fixtures";
import { validateGoogleReportCandidate } from "./google-report-read.ts";

type Current = Parameters<typeof validateGoogleReportCandidate>[0];
type Request = NonNullable<ReturnType<typeof buildGa4ReportRequest>>;
type Scope = Pick<Current, "workspaceId" | "siteId">;

interface Dependencies {
  /** Trusted fixture or test repository only. Never accept this state from a request body. */
  current(scope: Scope): Promise<Current | null>;
  /** Fixture response for this exact request. No credential or outbound transport. */
  read(request: Request): Promise<unknown>;
}

function bound(current: Current | null, { workspaceId, siteId }: Scope): current is Current {
  return (
    current?.status === "connected" &&
    current.provider === "ga4" &&
    current.workspaceId === workspaceId &&
    current.siteId === siteId &&
    Number.isSafeInteger(current.revision) &&
    current.revision > 0 &&
    current.revision <= 2147483647
  );
}

/** Fixture workflow, not a job, route, transport, or database writer. */
export async function fulfillGa4ReportFixture(
  deps: Dependencies,
  input: Scope & { from: string; through: string },
) {
  const { workspaceId, siteId, from, through } = input;
  const scope = { workspaceId, siteId };
  const unavailable = { status: "unavailable" } as const;
  const unsupported = { status: "unsupported" } as const;
  try {
    const current = await deps.current({ ...scope });
    if (!bound(current, scope)) return unavailable;
    const { revision, property, verifiedHost, origin } = current;
    const request = buildGa4ReportRequest({
      property,
      verifiedHost,
      verifiedOrigin: origin,
      from,
      through,
    });
    if (!request) return unsupported;
    const body = await deps.read(request);
    const latest = await deps.current({ ...scope });
    if (
      !bound(latest, scope) ||
      latest.revision !== revision ||
      latest.property !== property ||
      latest.verifiedHost !== verifiedHost ||
      latest.origin !== origin
    )
      return unavailable;
    const decoded = decodeGa4Report({ from, through }, body);
    if (decoded.status === "unsupported") return unsupported;
    const { timezone, quality } = decoded;
    const candidate = validateGoogleReportCandidate(latest, {
      ...scope,
      provider: "ga4",
      revision,
      property,
      from,
      through,
      timezone,
      filter: { kind: "ga4_exact_organic_host", value: verifiedHost },
      rows: decoded.rows.map((row) => ({ ...row, timezone, quality })),
    });
    if (candidate.status !== "candidate") return unsupported;
    if (candidate.rows.length === 0) return { status: "no_data", flags: decoded.flags } as const;
    return { status: "validated", candidate, flags: decoded.flags } as const;
  } catch {
    return unavailable;
  }
}
