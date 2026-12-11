/** Internal GA4 request description. This module has no transport or credentials. */
interface Ga4ReportScope {
  /** Resource selected from trusted, authorized property inventory. */
  property: string;
  verifiedHost: string;
  verifiedOrigin: string;
  from: string;
  through: string;
}

const DAY_MS = 86_400_000;
const MAX_INCLUSIVE_DAYS = 31;
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function utcDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value
    ? parsed
    : NaN;
}

function exact(fieldName: "hostName" | "sessionDefaultChannelGroup", value: string) {
  return {
    filter: { fieldName, stringFilter: { matchType: "EXACT", caseSensitive: true, value } },
  } as const;
}

/** Use an already verified site and authorized selected property, never raw form fields. */
export function buildGa4ReportRequest(scope: Ga4ReportScope) {
  const { property, verifiedHost: host, verifiedOrigin, from, through } = scope;
  if (
    !/^properties\/[1-9][0-9]{0,30}$/.test(property) ||
    host.length > 253 ||
    !DOMAIN.test(host) ||
    !/[a-z]/.test(host.slice(host.lastIndexOf(".") + 1)) ||
    verifiedOrigin !== `https://${host}`
  )
    return null;

  // UTC is only calendar arithmetic here. Date strings are interpreted in the GA4 property timezone.
  const days = (utcDay(through) - utcDay(from)) / DAY_MS + 1;
  if (!Number.isInteger(days) || days < 1 || days > MAX_INCLUSIVE_DAYS) return null;

  return {
    property,
    body: {
      dateRanges: [{ startDate: from, endDate: through }],
      dimensions: [{ name: "date" }],
      metrics: [{ name: "sessions" }, { name: "keyEvents" }],
      dimensionFilter: {
        andGroup: {
          expressions: [
            exact("hostName", host),
            exact("sessionDefaultChannelGroup", "Organic Search"),
          ],
        },
      },
      keepEmptyRows: false,
      limit: String(days),
      returnPropertyQuota: true,
    },
  } as const;
}

/** After credential handling, classify a failed report without retaining provider messages. */
export function classifyGa4ReportFailure(status: number) {
  switch (status) {
    case 400:
      return "unsupported";
    case 401:
    case 403:
      return "reconnect";
    case 429:
      return "quota_deferred";
    case 500:
    case 503:
    case 504:
      return "transient_deferred";
    default:
      return "unavailable";
  }
}
