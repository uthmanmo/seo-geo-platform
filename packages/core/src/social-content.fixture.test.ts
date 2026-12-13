import { expect, it } from "vitest";
import { suggestFictionalSocialContent } from "./social-content.fixture.ts";

const scope = {
  workspaceId: "fictional-team",
  campaignId: "fictional-campaign",
  userId: "fictional-author",
};
const brief = {
  ...scope,
  revision: 1,
  locale: "en",
  format: "post",
  goal: "introduce",
  audience: "new_visitors",
  evidence: null,
} as const;

it("keeps missing claim evidence explicit instead of inventing it", () => {
  const draft = suggestFictionalSocialContent(scope, brief);
  expect(draft).toMatchObject({
    source: "fictional_fixture",
    status: "draft",
    revision: 1,
    locale: "en",
    format: "post",
  });
  expect(draft?.lines.at(-1)).toEqual({ slot: "evidence", state: "missing", text: null });
  expect(suggestFictionalSocialContent(scope, brief)).toEqual(draft);
});

it("returns a revision-bound Arabic script with only explicitly selected fictional evidence", () => {
  const draft = suggestFictionalSocialContent(scope, {
    ...brief,
    revision: 2,
    locale: "ar",
    format: "short_script",
    goal: "explain",
    evidence: "fictional_preview",
  });
  expect(draft).toMatchObject({
    ...scope,
    revision: 2,
    locale: "ar",
    format: "short_script",
    lines: [
      {
        slot: "opening",
        state: "text",
        text: "المشهد الأول: لمن يتعرّف علينا الآن، نعرض طريقة الاستخدام.",
      },
      { slot: "evidence", state: "fictional", text: "المثال هنا توضيحي ومن بيانات وهمية." },
    ],
  });
});

it("rejects other workspaces, campaigns and authors, unknown inputs and invalid revisions", () => {
  for (const patch of [
    { workspaceId: "outside" },
    { campaignId: "foreign" },
    { userId: "other" },
    { locale: "xx" },
    { format: "unknown" },
    { goal: "sell" },
    { audience: "raw user list" },
    { evidence: "invent a claim" },
    { revision: 0 },
    { revision: Infinity },
  ]) {
    expect(suggestFictionalSocialContent(scope, { ...brief, ...patch })).toBeNull();
  }
});
