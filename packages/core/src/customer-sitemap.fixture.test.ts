import { expect, it } from "vitest";
import { buildCustomerSitemapFixture as build } from "./customer-sitemap.fixture.ts";
const verifiedHost = "example.test";
const root = "https://example.test/";
const audit = (url: string) =>
  ({
    url,
    evidence: {
      source: "audit",
      status: 200,
      redirected: false,
      indexability: "allowed",
      canonical: url,
    },
  }) as const;
const imported = (url: string, reviewedAndIntended: boolean) =>
  ({
    url,
    trustedContentModifiedDate: "2024-02-29",
    evidence: { source: "import", reviewedAndIntended },
  }) as const;

it("generates escaped XML and distinguishes reviewed imports from trusted audit facts", () => {
  const r = build({
    verifiedHost,
    candidates: [
      imported(`${root}دليل?q=1&b=2`, true),
      { ...audit(root), trustedContentModifiedDate: "2024-02-29" },
    ],
  });
  if (r.status !== "ready") throw new Error(r.status);
  expect(r.xml).toContain("<loc>https://example.test/%D8%AF%D9%84%D9%8A%D9%84?q=1&amp;b=2</loc>");
  expect(r.xml.match(/<lastmod>/g)).toHaveLength(1);
  expect(r.preview.items.map(({ source }) => source)).toEqual(["audit", "unverified_import"]);
  expect(r.submission).toBe("manual_only");
});
it("excludes off-host, credentials, ports, fragments, dot paths, unknown canonical and blocked pages", () => {
  const r = build({
    verifiedHost,
    candidates: [
      ...[
        "https://example.test.evil.test/",
        "https://user@example.test/",
        "https://example.test:443/",
        "https://example.test/#section",
        "https://example.test/a/../b",
      ].map(audit),
      { ...audit(root), evidence: { ...audit(root).evidence, canonical: null } },
      {
        ...audit(`${root}redirect`),
        evidence: { ...audit(`${root}redirect`).evidence, redirected: true },
      },
      {
        ...audit(`${root}noindex`),
        evidence: { ...audit(`${root}noindex`).evidence, indexability: "noindex" },
      },
      imported(`${root}review`, false),
    ],
  });
  expect(r).toMatchObject({
    status: "no_eligible_urls",
    preview: {
      total: 0,
      excluded: { invalid_url: 5, non_indexable: 2, unconfirmed_canonical: 1, review_required: 1 },
    },
  });
});
it("deduplicates, omits conflicting dates and never silently truncates", () => {
  const r = build({
    verifiedHost,
    candidates: [
      { ...audit(root), trustedContentModifiedDate: "2024-01-01" },
      { ...audit(root), trustedContentModifiedDate: "2024-02-01" },
      imported(root, true),
    ],
  });
  expect(r).toMatchObject({
    status: "ready",
    preview: {
      total: 1,
      excluded: { duplicate: 2 },
      items: [{ url: root, lastmod: null, source: "audit" }],
    },
  });
  expect(
    build({ verifiedHost, candidates: Array.from({ length: 1001 }, () => audit(root)) }),
  ).toEqual({ status: "over_limit" });
});

it("does not let a reviewed import override known noindex evidence", () => {
  const noindex = {
    ...audit(root),
    evidence: { ...audit(root).evidence, indexability: "noindex" as const },
  };
  expect(build({ verifiedHost, candidates: [imported(root, true), noindex] })).toMatchObject({
    status: "no_eligible_urls",
    preview: { total: 0, excluded: { non_indexable: 2 } },
  });
});

it("keeps valid percent escapes exactly and excludes malformed ones in paths and queries", () => {
  const valid = `${root}alpha%2fb?q=%25&x=%2B`;
  const r = build({
    verifiedHost,
    candidates: [
      imported(valid, true),
      ...[`${root}end%`, `${root}%a?q=2`, `${root}search?q=%q1`].map((url) => imported(url, true)),
    ],
  });
  expect(r).toMatchObject({
    status: "ready",
    preview: { total: 1, excluded: { invalid_url: 3 }, items: [{ url: valid }] },
  });
  if (r.status !== "ready") throw new Error(r.status);
  expect(r.xml).toContain("alpha%2fb?q=%25&amp;x=%2B");
});

it("enforces the loc character bound without normalizing or shortening a URL", () => {
  const inside = root + "a".repeat(2047 - root.length);
  const outside = inside + "b";
  expect(
    build({ verifiedHost, candidates: [imported(inside, true), imported(outside, true)] }),
  ).toMatchObject({
    status: "ready",
    preview: { total: 1, excluded: { invalid_url: 1 }, items: [{ url: inside }] },
  });
});

it("keeps the full allowed row count but withholds XML over the post-escaping byte limit", () => {
  const bounded = Array.from({ length: 1000 }, (_, i) =>
    imported(`${root}path-${String(i)}`, true),
  );
  expect(build({ verifiedHost, candidates: bounded })).toMatchObject({
    status: "ready",
    preview: { total: 1000 },
  });
  const expensive = Array.from({ length: 1000 }, (_, i) =>
    imported(`${root}path-${String(i)}?q=${"&".repeat(600)}`, true),
  );
  expect(expensive.reduce((n, candidate) => n + candidate.url.length, 0)).toBeLessThan(2_000_000);
  expect(build({ verifiedHost, candidates: expensive })).toEqual({ status: "over_limit" });
});
