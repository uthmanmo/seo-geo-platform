import { createHash } from "node:crypto";
import { CsvError, parseCsv } from "./csv-import.ts";

interface Scope {
  workspaceId: string;
  siteId: string;
  property: string;
  ownerId: string;
}
const MAX_BYTES = 200_000;
const MAX_ROWS = 500;
const hostPattern =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
function webUrl(raw: string) {
  if (!/^https?:\/\//i.test(raw) || raw.length > 2048 || /[\s\\]/u.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (url.username || url.password || url.port || !hostPattern.test(url.hostname)) return null;
    url.hash = "";
    return url.href.length <= 2048 ? url.href : null;
  } catch {
    return null;
  }
}
function importedUrl(raw: string) {
  const normalized = webUrl(raw);
  if (!normalized) return null;
  const suffix = /^https?:\/\/[^/?#]+([^#]*)/i.exec(raw)?.[1];
  if (suffix === undefined || /%(?![0-9a-f]{2})/i.test(suffix)) return null;
  try {
    const pathAndQuery = suffix.startsWith("/") ? suffix : `/${suffix}`;
    const encoded = pathAndQuery.replace(/[^\p{ASCII}]/gu, (character) =>
      encodeURIComponent(character),
    );
    // Host normalization and dropping fragments are allowed; path/query rewrites are not.
    return normalized.slice(new URL(normalized).origin.length) === encoded ? normalized : null;
  } catch {
    return null;
  }
}

function propertyScope(property: string) {
  const normalized = webUrl(property);
  if (
    !normalized ||
    normalized !== property ||
    !normalized.startsWith("https://") ||
    !normalized.endsWith("/") ||
    normalized.includes("?")
  )
    return null;
  return normalized;
}
function authorized(scope: Scope, verified: Scope | null) {
  return Boolean(
    verified &&
    scope.workspaceId &&
    scope.siteId &&
    scope.ownerId &&
    scope.workspaceId === verified.workspaceId &&
    scope.siteId === verified.siteId &&
    scope.ownerId === verified.ownerId &&
    scope.property === verified.property &&
    propertyScope(scope.property),
  );
}
function observationDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? value : null;
}

/** Offline evidence intake. Never fetch URLs or infer that a link exists or is toxic. */
export function importBacklinksFixture(scope: Scope, verified: Scope | null, bytes: Uint8Array) {
  if (!authorized(scope, verified)) return { status: "unavailable" } as const;
  if (bytes.byteLength > MAX_BYTES) return { status: "over_limit" } as const;
  try {
    const input = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const [header, ...rows] = parseCsv(input, {
      maxBytes: MAX_BYTES,
      maxRows: MAX_ROWS,
      maxColumns: 4,
      maxCellChars: 2048,
    });
    if (
      header?.[0] !== "source_url" ||
      header[1] !== "target_url" ||
      header.length < 2 ||
      header.length > 4 ||
      (header.length >= 3 && header[2] !== "observed_on") ||
      (header.length === 4 && header[3] !== "source_label")
    )
      return { status: "invalid_csv" } as const;
    const accepted = new Map<
      string,
      {
        source: string;
        target: string;
        observedOn: string | null;
        label: string | null;
        state: "imported_unverified" | "conflicting";
      }
    >();
    const rejected = [];
    let duplicates = 0;
    for (const [i, row] of rows.entries()) {
      const [rawSource = "", rawTarget = "", rawDate = "", rawLabel = ""] = row;
      const source = importedUrl(rawSource);
      const target = importedUrl(rawTarget);
      const observedOn = rawDate ? observationDate(rawDate) : null;
      const label = rawLabel || null;
      if (
        row.length !== header.length ||
        !source ||
        !target ||
        !target.startsWith(scope.property) ||
        (rawDate && !observedOn) ||
        rawLabel.length > 120 ||
        /^[=+@-]/u.test(rawLabel.trim()) ||
        /[\r\n\t]/u.test(rawLabel)
      ) {
        rejected.push(i + 1);
        continue;
      }
      const id = JSON.stringify([source, target]);
      const prior = accepted.get(id);
      if (prior) {
        duplicates++;
        if (prior.observedOn !== observedOn || prior.label !== label) {
          prior.state = "conflicting";
          prior.observedOn = null;
          prior.label = null;
        }
      } else accepted.set(id, { source, target, observedOn, label, state: "imported_unverified" });
    }
    return {
      status: "review_only",
      evidence: [...accepted.values()].sort(
        (a, b) => a.source.localeCompare(b.source) || a.target.localeCompare(b.target),
      ),
      rejectedDataRows: rejected,
      duplicates,
    } as const;
  } catch (error) {
    if (
      error instanceof CsvError &&
      ["too_large", "too_many_rows", "cell_too_long", "too_many_columns"].includes(error.code)
    )
      return { status: "over_limit" } as const;
    return { status: "invalid_csv" } as const;
  }
}

interface Review {
  line: string;
  reason: string;
  evidenceId: string;
}
function canonicalLine(raw: string) {
  if (raw.startsWith("domain:")) {
    const label = raw.slice(7);
    if (!label || /[\s/:?#@\\]/u.test(label)) return null;
    const normalized = webUrl(`https://${label}/`);
    if (!normalized) return null;
    return `domain:${new URL(normalized).hostname}`;
  }
  if (raw.includes("#")) return null;
  return webUrl(raw);
}

/** Preview computes exact manually reviewed lines; final bytes require an exact preview confirmation. */
export function previewDisavowFixture(input: {
  scope: Scope;
  verified: Scope | null;
  previous: readonly string[] | null;
  additions: readonly Review[];
  omissions: readonly Review[];
  eligibilityReviewed: boolean;
  revision: string;
}) {
  const { scope, verified, previous, additions, omissions, revision } = input;
  if (!authorized(scope, verified) || !input.eligibilityReviewed)
    return { status: "unavailable" } as const;
  const invalid = { status: "invalid_review" } as const;
  if (
    !/^[a-z0-9_-]{1,64}$/i.test(revision) ||
    previous === null ||
    previous.length + additions.length + omissions.length > MAX_ROWS
  )
    return invalid;
  const kept = new Set<string>();
  const added = new Set<string>();
  const omitted = new Set<string>();
  for (const raw of previous) {
    const line = canonicalLine(raw);
    if (!line || kept.has(line)) return invalid;
    kept.add(line);
  }
  for (const [mode, rows] of [
    ["add", additions],
    ["omit", omissions],
  ] as const) {
    for (const entry of rows) {
      const line = canonicalLine(entry.line);
      if (
        !line ||
        !entry.reason.trim() ||
        entry.reason.length > 500 ||
        !entry.evidenceId.trim() ||
        entry.evidenceId.length > 100
      )
        return invalid;
      if (mode === "add") {
        if (kept.has(line) || added.has(line) || omitted.has(line)) return invalid;
        added.add(line);
      } else {
        if (!kept.delete(line)) return invalid;
        omitted.add(line);
      }
    }
  }
  const lines = [...kept, ...added].sort();
  if (!lines.length || (!added.size && !omitted.size)) return invalid;
  const digest = createHash("sha256")
    .update(
      JSON.stringify([
        scope.workspaceId,
        scope.siteId,
        scope.property,
        scope.ownerId,
        revision,
        [...kept].sort(),
        [...added].sort(),
        [...omitted].sort(),
        additions,
        omissions,
      ]),
    )
    .digest("hex");
  return {
    status: "review_required",
    property: scope.property,
    revision,
    digest,
    retains: [...kept].sort(),
    adds: [...added].sort(),
    omits: [...omitted].sort(),
    lines,
    warning: "upload_replaces_current_list",
  } as const;
}

export function exportDisavowFixture(
  input: Parameters<typeof previewDisavowFixture>[0],
  confirmation: {
    digest: string;
    property: string;
    confirmReplacingListRisk: boolean;
    confirmOmissions: boolean;
  },
) {
  const preview = previewDisavowFixture(input);
  if (
    preview.status !== "review_required" ||
    !confirmation.confirmReplacingListRisk ||
    confirmation.digest !== preview.digest ||
    confirmation.property !== preview.property ||
    (preview.omits.length > 0 && !confirmation.confirmOmissions)
  )
    return { status: "confirmation_required" } as const;
  const text = `${preview.lines.join("\n")}\n`;
  if (Buffer.byteLength(text, "utf8") > MAX_BYTES) return { status: "over_limit" } as const;
  return {
    status: "local_draft",
    filename: "disavow-draft.txt",
    property: preview.property,
    text,
    warning: preview.warning,
  } as const;
}
