// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { UsageSummary } from "@seo-geo/credits";
import { UsageView } from "./usage-view";

const summary: UsageSummary = {
  period: "2026-12",
  resetsAt: "2027-01-01T00:00:00.000Z",
  balance: 5453,
  held: 7,
  allowance: { granted: 5000, used: 47, remaining: 4953 },
  keptCredits: 500,
  byAction: [
    { action: "ai_check", used: 27, returned: 10 },
    { action: "audit", used: 50, returned: 20 },
  ],
  plan: "pro",
  history: [
    {
      id: "a",
      at: "2026-12-09T10:00:00.000Z",
      type: "action",
      action: "audit",
      change: -30,
      status: "partly_returned",
    },
    {
      id: "b",
      at: "2026-12-09T09:00:00.000Z",
      type: "action",
      action: "ai_check",
      change: 0,
      status: "returned",
    },
    { id: "c", at: "2026-12-01T00:00:00.000Z", type: "plan_credits", change: 5000 },
    { id: "d", at: "2026-12-01T00:00:00.000Z", type: "purchase", change: 500 },
  ],
};

const BANNED =
  /openai|chatgpt|gpt|claude|gemini|perplexity|anthropic|engine|model|ledger|reservation/i;

describe("UsageView", () => {
  it("shows plan credits and kept credits apart, with the reset date (English)", () => {
    const { container } = render(
      <UsageView
        lang="en"
        digits="latn"
        summary={summary}
        tracking={{ prompts: { used: 12, limit: 30 }, engines: { used: 2, limit: 3 } }}
      />,
    );
    expect(screen.getByTestId("balance").textContent).toBe("5,453");
    expect(container.textContent).toContain("From this month's plan: 4,953");
    expect(container.textContent).toContain(
      "Credits you bought or were added to your account: 500",
    );
    expect(container.textContent).toContain("Held by running actions: 7");
    expect(container.textContent).toContain("Used: 47. Left: 4,953.");
    expect(container.textContent).toContain("January 1, 2027");
    expect(container.textContent).toContain("Questions tracked: 12 of 30");
    expect(container.textContent).toContain("It does not use credits.");
    expect(container.textContent).not.toMatch(BANNED);
    const history = within(screen.getByRole("region", { name: "History" }));
    expect(history.getByText("Partly returned")).toBeTruthy();
    expect(history.getByText("Returned")).toBeTruthy();
    expect(history.getByText("+5,000")).toBeTruthy();
    expect(history.getByText("-30")).toBeTruthy();
  });

  it("renders Arabic with Arabic digits and no engine words", () => {
    const { container } = render(
      <UsageView lang="ar" digits="arab" summary={summary} tracking="none" />,
    );
    expect(screen.getByTestId("balance").textContent).toBe("٥٬٤٥٣");
    expect(container.textContent).toContain("غير مضمّنة في خطتك");
    expect(container.textContent).toContain("أُعيد جزء منه");
    expect(container.textContent).not.toMatch(BANNED);
  });

  it("hides the tracking block when the plan is unknown, and handles no allowance and no use", () => {
    const empty: UsageSummary = {
      ...summary,
      allowance: null,
      byAction: [],
      history: [],
      held: 0,
      plan: null,
    };
    const { container } = render(
      <UsageView lang="en" digits="latn" summary={empty} tracking={null} />,
    );
    expect(container.textContent).toContain("No plan credits this month.");
    expect(container.textContent).toContain("No credits used this month.");
    expect(container.textContent).not.toContain("Scheduled AI tracking");
    expect(container.textContent).not.toContain("Held by running actions");
  });
});

describe("UsageView AI check limit", () => {
  const view = (lang: "en" | "ar", checks: { used: number; limit: number } | null) =>
    render(
      <UsageView
        lang={lang}
        digits={lang === "ar" ? "arab" : "latn"}
        summary={summary}
        tracking={null}
        checks={checks}
      />,
    );

  it("shows used of limit and the reset date, no warning far from the limit", () => {
    const { container } = view("en", { used: 120, limit: 400 });
    expect(container.textContent).toContain("Checks this month: 120 of 400");
    expect(container.textContent).toContain("Resets on January 1, 2027.");
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.textContent).not.toMatch(BANNED);
  });

  it("warns near the limit and says what is left", () => {
    view("en", { used: 320, limit: 400 });
    expect(screen.getByRole("status").textContent).toBe(
      "You are close to this month's limit. Checks remaining: 80.",
    );
  });

  it("says the limit is reached, when more can run, and that credits are not affected", () => {
    view("en", { used: 400, limit: 400 });
    expect(screen.getByRole("status").textContent).toContain(
      "You reached this month's limit of 400 checks. You can run more from January 1, 2027.",
    );
    expect(screen.getByRole("status").textContent).toContain("Your credits are not affected.");
  });

  it("shows nothing when the plan has no cap, and works in Arabic", () => {
    const none = view("en", null);
    expect(none.container.textContent).not.toContain("Checks this month");
    none.unmount();
    const { container } = view("ar", { used: 400, limit: 400 });
    expect(container.textContent).toContain("وصلت إلى حد هذا الشهر");
    expect(container.textContent).not.toMatch(/\{|\}/);
  });
});
