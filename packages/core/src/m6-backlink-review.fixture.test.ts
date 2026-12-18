import { expect, it } from "vitest";
import {
  exportDisavowFixture as draft,
  importBacklinksFixture as intake,
  previewDisavowFixture as preview,
} from "./m6-backlink-review.fixture.ts";
const scope = {
  workspaceId: "a",
  siteId: "verified",
  ownerId: "member",
  property: "https://example.test/blog/",
};
const bytes = (text: string) => new TextEncoder().encode(text);
const root = scope.property;
const source = "https://referrer.test/path?a=1&b=2";
const reviewed = {
  scope,
  verified: scope,
  previous: ["domain:keep.test", "domain:omit.test"],
  eligibilityReviewed: true,
  revision: "v1",
  additions: [{ line: source, reason: "synthetic manual evidence review", evidenceId: "review1" }],
  omissions: [
    { line: "domain:omit.test", reason: "synthetic review of prior rule", evidenceId: "review2" },
  ],
};

it("imports bounded UTF-8 evidence without fetching or deciding risk", () => {
  const r = intake(
    scope,
    scope,
    bytes(
      `source_url,target_url,observed_on,source_label\n${source}#mark,${root}entry,2024-02-29,مراجعة\n${source},${root}entry,2024-02-29,مختلف\n${source},https://example.test/blog-elsewhere/x,2024-02-29,no\nhttps://u@referrer.test/,${root}entry,2024-02-29,no\n${source},${root}entry,2024-02-29,=1+1`,
    ),
  );
  expect(r).toEqual({
    status: "review_only",
    evidence: [
      { source, target: `${root}entry`, observedOn: null, label: null, state: "conflicting" },
    ],
    rejectedDataRows: [3, 4, 5],
    duplicates: 1,
  });
  expect(intake(scope, scope, new Uint8Array([0xff]))).toEqual({ status: "invalid_csv" });
  expect(intake(scope, { ...scope, workspaceId: "cross" }, bytes("x"))).toEqual({
    status: "unavailable",
  });
});
it("preserves current rules by default and requires property, digest, risk and omission confirmation", () => {
  const p = preview(reviewed);
  if (p.status !== "review_required") throw new Error(p.status);
  expect(p).toMatchObject({
    retains: ["domain:keep.test"],
    omits: ["domain:omit.test"],
    adds: [source],
    warning: "upload_replaces_current_list",
  });
  const confirm = {
    digest: p.digest,
    property: scope.property,
    confirmReplacingListRisk: true,
    confirmOmissions: true,
  };
  expect(draft(reviewed, confirm)).toEqual({
    status: "local_draft",
    filename: "disavow-draft.txt",
    property: scope.property,
    text: `domain:keep.test\n${source}\n`,
    warning: "upload_replaces_current_list",
  });
  for (const patch of [
    { digest: "old" },
    { property: "https://example.test/" },
    { confirmOmissions: false },
    { confirmReplacingListRisk: false },
  ])
    expect(draft(reviewed, { ...confirm, ...patch })).toEqual({ status: "confirmation_required" });
  expect(preview({ ...reviewed, omissions: [] })).toMatchObject({
    status: "review_required",
    retains: ["domain:keep.test", "domain:omit.test"],
  });
});
it("rejects domain properties, ambiguous previous state, injection and mismatched scope", () => {
  const domain = { ...scope, property: "sc-domain:example.test" };
  expect(preview({ ...reviewed, scope: domain, verified: domain })).toEqual({
    status: "unavailable",
  });
  expect(preview({ ...reviewed, previous: null })).toEqual({ status: "invalid_review" });
  for (const line of [
    "domain:good.test\ndomain:injected.test",
    "https://u@referrer.test/",
    "domain:host.test/path",
    "https://referrer.test/a#x",
    "=bad",
  ])
    expect(
      preview({ ...reviewed, additions: [{ line, reason: "reviewed", evidenceId: "row" }] }),
    ).toEqual({ status: "invalid_review" });
  expect(preview({ ...reviewed, verified: { ...scope, ownerId: "other" } })).toEqual({
    status: "unavailable",
  });
  expect(
    preview({
      ...reviewed,
      additions: [{ line: "domain:مثال.test", reason: "test", evidenceId: "row" }],
    }),
  ).toMatchObject({ status: "review_required", adds: ["domain:xn--mgbh0fb.test"] });
});

it("does not silently drop rows or accept over-limit input", () => {
  const row = `${source},${root}entry`;
  const csv = ["source_url,target_url", ...Array.from({ length: 501 }, () => row)].join("\n");
  expect(intake(scope, scope, bytes(csv))).toEqual({ status: "over_limit" });
  expect(intake(scope, scope, new Uint8Array(200001))).toEqual({ status: "over_limit" });
});

it("normalizes the host and drops fragments without rewriting imported paths or queries", () => {
  const rows = [
    "source_url,target_url",
    `https://REFERRER.test/path?a=1&b=2#mark,${root}entry`,
    `https://referrer.test/path?b=2&a=1,${root}entry`,
    `https://referrer.test/folder/../path?a=1&b=2,${root}entry`,
    `https://referrer.test/path,https://example.test/other/../blog/entry`,
    `https://referrer.test/path?q=%,${root}entry`,
    `https://مرجع.test/دليل,${root}دليل`,
  ];
  const r = intake(scope, scope, bytes(rows.join("\n")));
  expect(r).toMatchObject({ status: "review_only", duplicates: 0, rejectedDataRows: [3, 4, 5] });
  if (r.status !== "review_only") throw new Error(r.status);
  expect(r.evidence.map(({ source, target }) => [source, target])).toEqual([
    ["https://referrer.test/path?a=1&b=2", `${root}entry`],
    ["https://referrer.test/path?b=2&a=1", `${root}entry`],
    [new URL("https://مرجع.test/دليل").href, new URL(`${root}دليل`).href],
  ]);
});
