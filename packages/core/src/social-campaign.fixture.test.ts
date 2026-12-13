import { expect, it } from "vitest";
import { createSocialCampaignFixture } from "./social-campaign.fixture.ts";

const scope = { workspaceId: "fixture-team", campaignId: "fixture-campaign" };
const author = { ...scope, userId: "fixture-author", role: "author" as const };
const reviewer = { ...scope, userId: "fixture-reviewer", role: "reviewer" as const };
const input = { channel: "linkedin", locale: "ar", text: "مثال لحملة تجريبية" } as const;

it("keeps fictional drafts separate from approval and allows only manual review", () => {
  const desk = createSocialCampaignFixture(scope);
  const draft = desk.write(author, input);
  if (!draft) throw new Error("expected draft");
  expect(draft).toMatchObject({ ...input, authorId: author.userId, revision: 1, status: "draft" });
  expect(desk.review(author, draft.target)).toBeNull();
  expect(desk.review(reviewer, draft.target)?.status).toBe("ready_for_manual_review");
  expect(desk.review(reviewer, draft.target)).toBeNull();
  expect(Object.keys(desk).sort()).toEqual(["inspect", "requestChanges", "review", "write"]);
});

it("rejects foreign scopes and review targets across desks, plus stale targets after an edit", () => {
  const desk = createSocialCampaignFixture(scope);
  const first = desk.write(author, input);
  if (!first) throw new Error("expected draft");
  const other = createSocialCampaignFixture(scope);
  expect(other.write(author, input)?.revision).toBe(first.revision);
  expect(other.review(reviewer, first.target)).toBeNull();
  expect(desk.inspect({ ...reviewer, workspaceId: "outside" })).toBeNull();
  expect(desk.review({ ...reviewer, campaignId: "other" }, first.target)).toBeNull();
  expect(desk.review(reviewer, first.target)).not.toBeNull();
  const edited = desk.write(author, { ...input, text: "Edited fictional note" });
  expect(edited).toMatchObject({ revision: 2, status: "draft" });
  expect(desk.review(reviewer, first.target)).toBeNull();
});

it("does not accept empty or oversized drafts, invalid labels or edits by a reviewer", () => {
  const desk = createSocialCampaignFixture(scope);
  for (const patch of [
    { text: " " },
    { text: "x".repeat(2001) },
    { channel: "other" },
    { locale: "unknown" },
  ])
    expect(desk.write(author, { ...input, ...patch })).toBeNull();
  expect(desk.write(reviewer, input)).toBeNull();
  expect(desk.inspect(author)).toBeNull();
});

it("records a revision-bound request for changes and never carries it into the rewrite", () => {
  const desk = createSocialCampaignFixture(scope);
  const first = desk.write(author, input);
  if (!first) throw new Error("expected draft");
  expect(desk.requestChanges(reviewer, first.target, "check_claim")).toMatchObject({
    status: "changes_requested",
    feedback: { reason: "check_claim", reviewerId: reviewer.userId },
    revision: 1,
  });
  expect(desk.review(reviewer, first.target)).toBeNull();
  expect(desk.requestChanges(reviewer, first.target, "check_claim")).toBeNull();
  const second = desk.write(author, { ...input, text: "Revised fictional draft" });
  if (!second) throw new Error("expected rewrite");
  expect(second).toMatchObject({ status: "draft", feedback: null, revision: 2 });
  expect(desk.requestChanges(reviewer, first.target, "check_claim")).toBeNull();
  expect(desk.review(reviewer, second.target)?.status).toBe("ready_for_manual_review");
});

it("rejects self-review, foreign scope, and unrecognized feedback without changing the draft", () => {
  const desk = createSocialCampaignFixture(scope);
  const draft = desk.write(author, input);
  if (!draft) throw new Error("expected draft");
  expect(
    desk.requestChanges({ ...reviewer, userId: author.userId }, draft.target, "check_claim"),
  ).toBeNull();
  expect(
    desk.requestChanges({ ...reviewer, workspaceId: "elsewhere" }, draft.target, "check_claim"),
  ).toBeNull();
  expect(desk.requestChanges(reviewer, draft.target, "private free text")).toBeNull();
  expect(desk.inspect(author)).toEqual(draft);
});
