import { expect, it } from "vitest";
import { buildSchemaFixture as build } from "./schema-builder.fixture.ts";
const root = "https://example.test/";
const page = `${root}guide`;
const base = { verifiedHost: "example.test", page, matchesVisibleContent: true };
const article = {
  kind: "Article",
  headline: 'دليل </script> & "نص"',
  author: { type: "Person", name: "هدى" },
  datePublished: "2024-02-29",
};
const org = { kind: "Organization", name: "شركة الاختبار", url: root };
const breadcrumbs = {
  kind: "BreadcrumbList",
  items: [
    { label: "الرئيسية", url: root },
    { label: "دليل", url: page },
  ],
};
const invalid = { status: "invalid_facts" };
function parse(facts: unknown) {
  const r = build({ ...base, facts });
  if (r.status !== "ready") throw new Error(r.status);
  return { result: r, value: JSON.parse(r.json) as unknown };
}

it("serializes deterministic typed presets, escapes markup-like text and preserves Arabic", () => {
  const { result, value } = parse(article);
  expect(result.json).not.toContain("</script>");
  expect(result.json).toContain("هدى");
  expect(value).toEqual({
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.headline,
    author: { "@type": "Person", name: "هدى" },
    datePublished: "2024-02-29",
  });
  expect(parse(org).value).toEqual({
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "شركة الاختبار",
    url: root,
  });
  expect(parse(breadcrumbs).value).toEqual({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "الرئيسية", item: root },
      { "@type": "ListItem", position: 2, name: "دليل", item: page },
    ],
  });
});
it("does not infer facts, accept arbitrary fields or allow unrelated or credentialed URLs", () => {
  expect(build({ ...base, matchesVisibleContent: false, facts: article })).toEqual({
    status: "confirmation_required",
  });
  for (const facts of [
    { ...article, author: null },
    { ...article, dateModified: "2024-02-28" },
    { ...article, datePublished: "2023-02-29" },
    { ...org, rating: 5 },
    { ...org, url: "javascript:alert(1)" },
    { ...org, url: "https://x@example.test/" },
    { ...org, url: "https://example.test.evil.test/" },
    { ...breadcrumbs, items: breadcrumbs.items.slice(0, 1) },
    { ...breadcrumbs, items: [...breadcrumbs.items].reverse() },
  ])
    expect(build({ ...base, facts })).toEqual(invalid);
});
it("reports duplicate only from exact page/type evidence and separates Google eligibility", () => {
  expect(build({ ...base, facts: article, existing: { page, types: ["Article"] } })).toMatchObject({
    status: "ready",
    warning: "existing_type_observed",
    google: { status: "eligibility_not_assessed" },
  });
  expect(
    build({ ...base, facts: article, existing: { page: root, types: ["Article"] } }),
  ).toMatchObject({ status: "ready", warning: null });
  expect(
    build({ ...base, facts: article, existing: { page, types: ["Organization"] } }),
  ).toMatchObject({ status: "ready", warning: null });
});

it("serializes Arabic path URLs while preserving the Arabic breadcrumb label", () => {
  const arabicPage = `${root}دليل`;
  const encodedPage = `${root}%D8%AF%D9%84%D9%8A%D9%84`;
  const result = build({
    ...base,
    page: arabicPage,
    facts: {
      ...breadcrumbs,
      items: [
        { label: "الرئيسية", url: root },
        { label: "دليل", url: encodedPage },
      ],
    },
    existing: { page: encodedPage, types: ["BreadcrumbList"] },
  });
  if (result.status !== "ready") throw new Error(result.status);
  expect(result.warning).toBe("existing_type_observed");
  expect(JSON.parse(result.json)).toMatchObject({
    itemListElement: [{ item: root }, { name: "دليل", item: encodedPage }],
  });
  expect(
    build({
      ...base,
      page: arabicPage,
      facts: {
        ...breadcrumbs,
        items: [
          { label: "First", url: arabicPage },
          { label: "Second", url: encodedPage },
        ],
      },
    }),
  ).toEqual(invalid);
});

it("keeps exact same-host path rules and refuses malformed escapes or oversized encoded URLs", () => {
  for (const url of [
    `${root}bad%q1`,
    `${root}a/../دليل`,
    `${root}دليل#part`,
    `${root}${"د".repeat(400)}`,
  ]) {
    expect(build({ ...base, facts: { ...org, url } })).toEqual(invalid);
  }
});
