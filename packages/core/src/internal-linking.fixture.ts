import { extractLinks } from "./html-audit.ts";

interface Page {
  url: string;
  baseUrl?: string;
  canonical: string | null;
  disposition: "eligible" | "excluded" | "unknown";
  locale: string;
  title: string;
  /** Optional synthetic static evidence; caller must not retrieve missing HTML. */
  html?: string;
}
const keyOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
function urlOnOrigin(value: string, origin: string, base?: string) {
  if (!value || value.length > 2048 || /%(?![0-9a-f]{2})/i.test(value)) return null;
  try {
    const url = new URL(value, base);
    if (url.protocol !== "https:" || url.origin !== origin || url.username || url.password)
      return null;
    url.hash = "";
    return url.href.length <= 2048 ? url.href : null;
  } catch {
    return null;
  }
}
function words(title: string) {
  const normalized = title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\u0640|\p{M}/gu, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي");
  return new Set(normalized.split(/[^\p{L}\p{N}]+/u).filter((token) => token.length >= 3));
}

/** Static snapshot fixture. Does not fetch pages, retain source HTML or edit the site. */
export function analyzeInternalLinksFixture(input: {
  workspaceId: string;
  siteId: string;
  verifiedOrigin: string;
  snapshot: {
    workspaceId: string;
    siteId: string;
    id: string;
    complete: boolean;
    pages: readonly Page[];
  };
}) {
  const invalid = { status: "invalid_fixture" } as const;
  const { workspaceId, siteId, verifiedOrigin: origin, snapshot } = input;
  if (
    !workspaceId ||
    !siteId ||
    !snapshot.id ||
    workspaceId !== snapshot.workspaceId ||
    siteId !== snapshot.siteId ||
    !/^https:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/.test(origin) ||
    snapshot.pages.length > 150
  )
    return invalid;
  let sourceChars = 0;
  let coverageComplete = snapshot.complete;
  const pages = new Map<string, Page>();
  const eligible = new Map<string, Page>();
  for (const page of snapshot.pages) {
    const url = urlOnOrigin(page.url, origin);
    if (
      !url ||
      url !== page.url ||
      pages.has(url) ||
      page.title.length > 320 ||
      !/^[a-z]{2}(?:-[A-Z]{2})?$/.test(page.locale)
    )
      return invalid;
    pages.set(url, page);
    if (
      page.disposition === "unknown" ||
      (page.disposition === "eligible" && page.canonical !== url)
    )
      coverageComplete = false;
    if (page.disposition !== "eligible" || page.canonical !== url) continue;
    eligible.set(url, page);
    sourceChars += page.html?.length ?? 0;
    if (page.html === undefined) coverageComplete = false;
    if (sourceChars > 750_000) return { status: "over_limit" } as const;
  }
  const inbound = new Map<string, Set<string>>();
  const unresolved = new Map<
    string,
    {
      from: string;
      to: string;
      state: "excluded_target" | "absent_from_snapshot" | "unknown_target";
    }
  >();
  const outgoing = new Set<string>();
  const readable = new Set<string>();
  let scanned = 0;
  try {
    for (const [from, page] of eligible) {
      if (page.html === undefined) continue;
      const base = page.baseUrl === undefined ? from : urlOnOrigin(page.baseUrl, origin);
      if (!base) {
        coverageComplete = false;
        continue;
      }
      readable.add(from);
      for (const href of extractLinks(page.html)) {
        if (++scanned > 5000) return { status: "over_limit" } as const;
        const to = urlOnOrigin(href, origin, base);
        if (!to || to === from) continue;
        const key = JSON.stringify([from, to]);
        if (outgoing.has(key)) continue;
        outgoing.add(key);
        if (!eligible.has(to)) {
          const target = pages.get(to);
          const state =
            target === undefined
              ? "absent_from_snapshot"
              : target.disposition === "excluded"
                ? "excluded_target"
                : "unknown_target";
          unresolved.set(key, { from, to, state });
          continue;
        }
        const sources = inbound.get(to) ?? new Set<string>();
        sources.add(from);
        inbound.set(to, sources);
      }
    }
  } catch {
    return invalid;
  }
  const graph = [...eligible.keys()]
    .sort(keyOrder)
    .map((url) => ({ url, incoming: [...(inbound.get(url) ?? [])].sort(keyOrder) }));
  const tokenSets = new Map([...eligible].map(([url, page]) => [url, words(page.title)]));
  const suggestions = [];
  for (const { url: to, incoming } of graph) {
    if (incoming.length) continue;
    const target = eligible.get(to);
    if (!target) continue;
    for (const from of readable) {
      const source = eligible.get(from);
      if (
        !source ||
        from === to ||
        source.locale !== target.locale ||
        outgoing.has(JSON.stringify([from, to]))
      )
        continue;
      const overlap = [...(tokenSets.get(from) ?? [])]
        .filter((token) => tokenSets.get(to)?.has(token))
        .sort(keyOrder);
      if (overlap.length)
        suggestions.push({
          from,
          to,
          matchingTitleTerms: overlap,
          reason: "same_locale_title_overlap",
        });
    }
  }
  suggestions.sort(
    (a, b) =>
      b.matchingTitleTerms.length - a.matchingTitleTerms.length ||
      keyOrder(a.to, b.to) ||
      keyOrder(a.from, b.from),
  );
  return {
    status: "analyzed",
    version: "fixture-v1",
    snapshotId: snapshot.id,
    coverage: coverageComplete ? "snapshot_complete" : "partial",
    graph,
    zeroObservedInbound: graph.filter((row) => !row.incoming.length).map((row) => row.url),
    unresolved: [...unresolved.values()]
      .map(({ from, to, state }) => ({
        from,
        to,
        state:
          state === "absent_from_snapshot"
            ? coverageComplete
              ? ("missing_target" as const)
              : ("unknown_crawl_coverage" as const)
            : state,
      }))
      .sort((a, b) => keyOrder(a.from, b.from) || keyOrder(a.to, b.to)),
    suggestions: suggestions.slice(0, 100),
    suggestionsTruncated: suggestions.length > 100,
  } as const;
}
