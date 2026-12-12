interface GscReportScope {
  /** Already selected from authorized provider inventory, never a raw browser value. */
  property: string;
  verifiedOrigin: string;
  from: string;
  through: string;
}

const HTTPS_ORIGIN =
  /^https:\/\/((?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)$/;
const DAY_MS = 86_400_000;
const MAX_INCLUSIVE_DAYS = 31;

function day(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value
    ? parsed
    : NaN;
}

/** Pure request description, no Google read, credentials or fallback to property-wide data. */
export function buildGscReportRequest({ property, verifiedOrigin, from, through }: GscReportScope) {
  const host = HTTPS_ORIGIN.exec(verifiedOrigin)?.[1];
  if (
    !host ||
    verifiedOrigin !== `https://${host}` ||
    !/[a-z]/.test(host.slice(host.lastIndexOf(".") + 1)) ||
    (property !== `sc-domain:${host}` && property !== `${verifiedOrigin}/`)
  )
    return null;
  const days = (day(through) - day(from)) / DAY_MS + 1;
  if (!Number.isInteger(days) || days < 1 || days > MAX_INCLUSIVE_DAYS) return null;
  // Host grammar allows only letters, digits, hyphens and dots. Escape dots and anchor the root prefix.
  const expression = `^https://${host.replaceAll(".", "\\.")}/`;
  return {
    siteUrl: property,
    sourceTimezone: "America/Los_Angeles",
    body: {
      startDate: from,
      endDate: through,
      dimensions: ["date"],
      type: "web",
      scope: "overall",
      aggregationType: "auto",
      dataState: "final",
      rowLimit: days,
      dimensionFilterGroups: [
        {
          groupType: "and",
          filters: [{ dimension: "page", operator: "includingRegex", expression }],
        },
      ],
    },
  } as const;
}
