import { expect, it } from "vitest";
import { analyzeInternalLinksFixture as build } from "./internal-linking.fixture.ts";
const origin = "https://example.test";
const page = (path: string, title: string, html?: string) => ({
  url: `${origin}${path}`,
  canonical: `${origin}${path}`,
  title,
  locale: "ar",
  disposition: "eligible" as const,
  ...(html === undefined ? {} : { html }),
});
const a = page(
  "/a",
  "دليل الأمان الرقمي",
  '<a href="../b#anchor">موجود</a><a href="/b">مكرر</a><a href="mailto:x@example.test">بريد</a><a href="https://outside.test">خارج</a><a href="/missing">missing</a><a href="/excluded">excluded</a><a href="/unknown">unknown</a><a href="/a#same">same</a>',
);
const b = page("/b", "الأمان الرقمي للمواقع", "");
const c = page("/c", "الامان الرقمي للنشر", "");
const excluded = { ...page("/excluded", "excluded"), disposition: "excluded" as const };
const unknown = { ...page("/unknown", "unknown"), canonical: null };
const input = {
  verifiedOrigin: origin,
  workspaceId: "one",
  siteId: "site",
  snapshot: {
    workspaceId: "one",
    siteId: "site",
    id: "audit",
    complete: true,
    pages: [a, b, c, excluded, unknown],
  },
};

it("resolves static HTML, deduplicates anchors, separates unresolved reasons and explains title overlap", () => {
  const r = build(input);
  expect(r).toMatchObject({
    status: "analyzed",
    coverage: "partial",
    graph: [
      { url: a.url, incoming: [] },
      { url: b.url, incoming: [a.url] },
      { url: c.url, incoming: [] },
    ],
    zeroObservedInbound: [a.url, c.url],
    unresolved: [
      { state: "excluded_target" },
      { state: "unknown_crawl_coverage" },
      { state: "unknown_target" },
    ],
  });
  if (r.status !== "analyzed") throw new Error(r.status);
  expect(r.suggestions).toContainEqual({
    from: a.url,
    to: c.url,
    matchingTitleTerms: ["الامان", "الرقمي"],
    reason: "same_locale_title_overlap",
  });
  expect(r.suggestions.some((suggestion) => suggestion.to === b.url)).toBe(false);
  expect(
    build({
      ...input,
      snapshot: { ...input.snapshot, pages: [...input.snapshot.pages].reverse() },
    }),
  ).toEqual(r);
});
it("does not derive off-origin links or treat missing HTML as full coverage", () => {
  const r = build({
    ...input,
    snapshot: {
      ...input.snapshot,
      pages: [
        { ...a, baseUrl: "https://outside.test/" },
        page("/no-html", "الأمان الرقمي"),
        { ...c, locale: "en" },
      ],
    },
  });
  expect(r).toMatchObject({
    status: "analyzed",
    coverage: "partial",
    unresolved: [],
    suggestions: [],
  });
});
it("rejects a cross-tenant snapshot or ambiguous duplicate page", () => {
  expect(build({ ...input, workspaceId: "other" })).toEqual({ status: "invalid_fixture" });
  expect(build({ ...input, snapshot: { ...input.snapshot, pages: [a, a] } })).toEqual({
    status: "invalid_fixture",
  });
});

it("calls a target missing only in a complete snapshot, independent of input order", () => {
  const source = page("/source", "رابط", '<a href="/not-listed">رابط</a>');
  const target = `${origin}/not-listed`;
  const run = (pages: typeof input.snapshot.pages, complete = true) =>
    build({ ...input, snapshot: { ...input.snapshot, pages, complete } });
  expect(run([source])).toMatchObject({
    status: "analyzed",
    coverage: "snapshot_complete",
    unresolved: [{ from: source.url, to: target, state: "missing_target" }],
  });
  const missingHtml = page("/without-html", "عنوان");
  expect(run([source, missingHtml])).toMatchObject({
    status: "analyzed",
    coverage: "partial",
    unresolved: [{ from: source.url, to: target, state: "unknown_crawl_coverage" }],
  });
  expect(run([missingHtml, source])).toEqual(run([source, missingHtml]));
  expect(run([source], false)).toMatchObject({
    unresolved: [{ to: target, state: "unknown_crawl_coverage" }],
  });
  const untrustedBase = { ...b, baseUrl: "https://outside.test/" };
  expect(run([source, untrustedBase])).toMatchObject({
    unresolved: [{ to: target, state: "unknown_crawl_coverage" }],
  });
});

it("keeps only HTTPS anchors with exact origin and valid escapes", () => {
  const source = {
    ...page(
      "/nested/source",
      "دليل",
      `<a href="next%20page#section">page</a>
      <a href="blob:${origin}/local-file">preview</a>
      <a href="tel:000">call</a>
      <a href="/malformed%q1">malformed</a>`,
    ),
    baseUrl: `${origin}/manual/`,
  };
  const target = page("/manual/next%20page", "التالي", "");
  const run = (rows: Parameters<typeof build>[0]["snapshot"]["pages"]) =>
    build({ ...input, snapshot: { ...input.snapshot, pages: rows } });
  expect(run([source, target])).toMatchObject({
    status: "analyzed",
    coverage: "snapshot_complete",
    graph: [
      { url: target.url, incoming: [source.url] },
      { url: source.url, incoming: [] },
    ],
    unresolved: [],
  });
  expect(run([{ ...source, baseUrl: `blob:${origin}/manual/` }, target])).toMatchObject({
    status: "analyzed",
    coverage: "partial",
    graph: [
      { url: target.url, incoming: [] },
      { url: source.url, incoming: [] },
    ],
    unresolved: [],
  });
});
