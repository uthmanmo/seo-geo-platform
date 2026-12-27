import { render, screen, within } from "@testing-library/react";
import { translate } from "@seo-geo/i18n";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AuditPage from "./page";

const SITE = "11111111-1111-4111-8111-111111111111";
const state: { audit: unknown; role: string; balance: number | Error; digits: "latn" | "arab" } = {
  audit: null,
  role: "viewer",
  balance: 250,
  digits: "latn",
};

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("../../../../../../../../lib/workspace-context", () => ({
  getWorkspaceContext: () =>
    Promise.resolve({ userId: "u", workspaceId: "w", slug: "acme", role: state.role }),
}));
vi.mock("./actions", () => ({
  startAuditAction: () => Promise.resolve(),
  cancelAuditAction: () => Promise.resolve(),
  setWeeklyAuditAction: () => Promise.resolve(),
}));
vi.mock("../../../../../../../../lib/sites-service", () => ({
  getSiteAudit: () =>
    state.audit instanceof Error
      ? Promise.reject(state.audit)
      : Promise.resolve(
          state.audit === null
            ? null
            : { diff: null, history: null, historical: false, ...state.audit, plan: "basic" },
        ),
}));
vi.mock("../../../../../../../../lib/credits-service", () => ({
  getLedger: () => ({
    balance: () =>
      state.balance instanceof Error
        ? Promise.reject(state.balance)
        : Promise.resolve(state.balance),
  }),
}));
vi.mock("../../../../../../../../lib/settings-data", () => ({
  readNumbering: () => Promise.resolve(state.digits),
}));

const site = (status: string, weekly = false) => ({
  id: SITE,
  domain: "a.example.test",
  status,
  weeklyAuditEnabled: weekly,
});
const run = (status: string, extra: object = {}) => ({
  id: "r",
  status,
  pagesFound: 12,
  cancellationPending: false,
  failureCode: null,
  createdAt: new Date(),
  startedAt: null,
  finishedAt: new Date("2026-12-05T10:00:00Z"),
  ...extra,
});

async function show(lang = "en", query: { error?: string; notice?: string } = {}) {
  render(
    await AuditPage({
      params: Promise.resolve({ locale: lang, ws: "acme", siteId: SITE }),
      searchParams: Promise.resolve(query),
    }),
  );
}

beforeEach(() => {
  document.body.innerHTML = "";
  state.role = "viewer";
  state.balance = 250;
  state.digits = "latn";
});

describe("the site this page belongs to", () => {
  it("shows an internationalised domain in its Unicode form", async () => {
    state.audit = {
      site: { ...site("verified"), domain: "xn--mgbh0fb.xn--mgberp4a5d4ar" },
      run: null,
      runs: [],
      report: null,
      total: 0,
      truncated: false,
    };
    await show("ar");
    expect(screen.getByText("مثال.السعودية")).toBeTruthy();
    expect(screen.queryByText("xn--mgbh0fb.xn--mgberp4a5d4ar")).toBeNull();
  });
});

describe("audit results page states", () => {
  it("empty (verified): says nothing was checked, no start button", async () => {
    state.audit = {
      site: site("verified"),
      run: null,
      runs: [],
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(screen.getByText("No audit yet")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("empty (pending site): asks to verify first", async () => {
    state.audit = {
      site: site("pending"),
      run: null,
      runs: [],
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(screen.getByText(/Verify ownership of this site first/)).toBeTruthy();
  });
  it("shows archive guidance rather than offering verification or another audit", async () => {
    state.role = "admin";
    state.audit = {
      site: site("archived"),
      run: null,
      runs: [],
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(
      screen.getByText(/An archived site stays in your history and cannot be restored/),
    ).toBeVisible();
    expect(screen.queryByText(/Verify ownership of this site first/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start an audit" })).not.toBeInTheDocument();
  });

  it("still lets an administrator cancel an audit that was running when the site was archived", async () => {
    state.role = "admin";
    const active = run("running");
    state.audit = {
      site: site("archived"),
      run: active,
      runs: [active],
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(screen.getByRole("button", { name: "Cancel audit" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Start an audit" })).not.toBeInTheDocument();
  });
  it("queued and running show plain status, no percentage", async () => {
    state.audit = {
      site: site("verified"),
      run: run("queued"),
      runs: [],
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(screen.getByText("The audit is waiting to start.")).toBeTruthy();
    document.body.innerHTML = "";
    state.audit = {
      site: site("verified"),
      run: run("running"),
      runs: [],
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(document.body.textContent).not.toMatch(/%/);
  });
  it("keeps refresh on this audit and announces an immediately canceled run", async () => {
    const canceled = run("canceled", { pagesFound: 0, cancellationPending: true });
    state.audit = {
      site: site("verified"),
      run: canceled,
      runs: [canceled],
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(screen.getByRole("link", { name: "Refresh" })).toHaveAttribute(
      "href",
      `/en/w/acme/sites/${SITE}/audit`,
    );
    expect(screen.getByRole("status")).toHaveTextContent("This audit was canceled.");
    expect(screen.queryByText(/Cancel requested/)).not.toBeInTheDocument();
  });
  it.each([
    [
      "en",
      "Cancel requested. A running audit stops at its next step.",
      "Cancel audit",
      "Start an audit",
      "Refresh",
      "Pages checked",
    ],
    [
      "ar",
      "تم طلب الإلغاء. يتوقف الفحص الجاري عند خطوته التالية.",
      "إلغاء الفحص",
      "ابدأ فحصاً",
      "تحديث",
      "الصفحات المفحوصة",
    ],
  ])(
    "reports stored cancellation and keeps refresh on a clean URL in %s",
    async (lang, pending, cancel, start, refresh, pages) => {
      state.role = "admin";
      const current = run("running", { cancellationPending: true, pagesFound: 7 });
      state.audit = {
        site: site("verified"),
        run: current,
        runs: [current],
        history: { older: null, pastFirstPage: false },
        report: null,
        total: 0,
        truncated: false,
      };
      await show(lang);
      expect(screen.getByRole("status")).toHaveTextContent(pending);
      expect(screen.getByRole("list")).toHaveTextContent(pending);
      expect(screen.getByRole("status")).toHaveTextContent(`${pages}: 7`);
      expect(screen.queryByRole("button", { name: cancel })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: start })).toBeDisabled();
      expect(screen.getByRole("link", { name: refresh })).toHaveAttribute(
        "href",
        `/${lang}/w/acme/sites/${SITE}/audit`,
      );
    },
  );

  it("ignores an old URL notice when a cancellation is not stored", async () => {
    state.role = "admin";
    const current = run("running");
    state.audit = {
      site: site("verified"),
      run: current,
      runs: [current],
      report: null,
      total: 0,
      truncated: false,
    };
    await show("en", { notice: "cancelRequested" });
    expect(screen.getByRole("status")).toHaveTextContent("The audit is running");
    expect(screen.queryByText(/Cancel requested/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel audit" })).toBeEnabled();
  });

  it("omits a zero placeholder while waiting for the first progress checkpoint", async () => {
    const current = run("running", { pagesFound: 0 });
    state.audit = {
      site: site("verified"),
      run: current,
      runs: [current, run("completed", { id: "prior", pagesFound: 7 })],
      history: { older: null, pastFirstPage: false },
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(screen.getByRole("status")).toHaveTextContent("The audit is running");
    expect(screen.getByRole("status")).not.toHaveTextContent("Pages checked");
    expect(screen.getByRole("list").textContent).not.toMatch(/: 0\b/);
  });
  it.each([
    { digits: "latn", current: "1,234", previous: "567" },
    { digits: "arab", current: "١٬٢٣٤", previous: "٥٦٧" },
  ] as const)(
    "formats progressing and historical counts with $digits digits",
    async ({ digits, current, previous }) => {
      state.digits = digits;
      const active = run("running", { pagesFound: 1234 });
      state.audit = {
        site: site("verified"),
        run: active,
        runs: [active, run("completed", { id: "prior", pagesFound: 567 })],
        history: { older: null, pastFirstPage: false },
        report: null,
        total: 0,
        truncated: false,
      };
      await show("ar");
      expect(screen.getByRole("status").textContent).toContain(current);
      expect(screen.getByRole("list").textContent).toContain(previous);
    },
  );

  it("uses Arabic-Indic digits for report totals, the ring and affected pages", async () => {
    state.digits = "arab";
    const current = run("completed");
    state.audit = {
      site: site("verified"),
      run: current,
      runs: [current],
      report: {
        pagesWithFindings: 2,
        pagesWithHigh: 2,
        totalFindings: 2,
        bySeverity: { high: 2, medium: 0, low: 0, info: 0 },
        severityProvisional: false,
        groups: [
          {
            code: "title_missing",
            severity: "high",
            category: "content",
            area: "seo",
            pages: 2,
            messageKey: "audit.finding.title_missing",
            sampleUrls: [],
          },
        ],
      },
      total: 2,
      truncated: false,
      creditsCharged: 4,
    };
    await show("ar");
    expect(screen.getByRole("img", { name: "١٠ / ١٢" })).toBeVisible();
    expect(screen.getByText("الصفحات المفحوصة").nextElementSibling).toHaveTextContent("١٢");
    expect(screen.getByText("الأرصدة المستخدمة").nextElementSibling).toHaveTextContent("٤");
    expect(screen.getAllByText("الصفحات المتأثرة: ٢")).toHaveLength(2);
  });
  it.each([
    [
      "insufficient_credits",
      "en",
      "There were not enough credits to start this audit. No pages were checked, and no credits were charged.",
    ],
    [
      "insufficient_credits",
      "ar",
      "لم يكفِ الرصيد لبدء هذا التدقيق. لم تُفحص أي صفحات ولم يُخصم شيء من الرصيد.",
    ],
    ["timed_out", "en", "The audit reached its time limit before it finished."],
  ])("failed: explains stored reason %s in %s", async (failureCode, locale, message) => {
    const failed = run("failed", { failureCode, pagesFound: 0 });
    state.audit = {
      site: site("verified"),
      run: failed,
      runs: [failed],
      report: null,
      total: 0,
      truncated: false,
      creditsCharged: null,
    };
    await show(locale);
    expect(screen.getByText(message)).toBeVisible();
  });

  it("failed: shows the reason in words", async () => {
    state.audit = {
      site: site("verified"),
      run: run("failed", { failureCode: "robots_unreachable" }),
      runs: [],
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(screen.getByText(/could not read the robots.txt/)).toBeTruthy();
  });
  it("completed with findings: groups, counts, partial note, provisional note", async () => {
    state.audit = {
      site: site("verified"),
      run: run("completed"),
      runs: [],
      report: {
        pagesWithFindings: 2,
        pagesWithHigh: 0,
        totalFindings: 3,
        bySeverity: { high: 0, medium: 2, low: 0, info: 0 },
        severityProvisional: true,
        groups: [
          {
            code: "title_missing",
            severity: "medium",
            category: "content",
            area: "seo",
            pages: 2,
            messageKey: "audit.finding.title_missing",
            sampleUrls: ["https://a.example.test/x"],
          },
        ],
      },
      total: 9000,
      truncated: true,
      creditsCharged: 4,
    };
    await show();
    expect(screen.getByText("9,000")).toBeTruthy();
    expect(screen.getByText("Credits used")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByText(/Finding details show only part of this audit/)).toBeTruthy();
    expect(screen.getByText("Audit totals")).toBeTruthy();
    expect(screen.getByText("Pages checked")).toBeTruthy();
    expect(screen.queryByText("Pages with findings")).toBeNull();
    expect(screen.queryByRole("img", { name: /^\d+ \/ \d+$/ })).toBeNull();
    expect(screen.queryByText("No problems found")).toBeNull();
    expect(screen.getByText(/first proposal/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Search (SEO)" })).toBeTruthy();
    expect(screen.getByText("https://a.example.test/x")).toBeTruthy();
  });
  it("completed with none: says no problems; Arabic renders", async () => {
    state.audit = {
      site: site("verified"),
      run: run("completed"),
      runs: [],
      report: {
        pagesWithFindings: 0,
        pagesWithHigh: 0,
        totalFindings: 0,
        bySeverity: { high: 0, medium: 0, low: 0, info: 0 },
        severityProvisional: true,
        groups: [],
      },
      total: 0,
      truncated: false,
      creditsCharged: null,
    };
    await show("ar");
    expect(screen.queryByText("الأرصدة المستخدمة")).toBeNull();
    expect(screen.getByText("لم نجد مشكلات في الصفحات التي فحصناها.")).toBeTruthy();
  });
  it("error: a failed read shows an alert, not a blank page", async () => {
    state.audit = new Error("db down");
    await show();
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});

describe("start and cancel controls (P1-05)", () => {
  const empty = (status: string) => ({
    site: site(status),
    run: null,
    runs: [],
    report: null,
    total: 0,
    truncated: false,
  });
  const queued = {
    site: site("verified"),
    run: run("queued", { id: "22222222-2222-4222-8222-222222222222" }),
    runs: [],
    report: null,
    total: 0,
    truncated: false,
  };

  it("a viewer sees no button, only why", async () => {
    state.audit = empty("verified");
    await show();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Only owners and admins can start an audit.")).toBeTruthy();
  });
  it("cost preview: shows cap, credits rule and balance before the first audit", async () => {
    state.role = "admin";
    state.audit = {
      site: site("verified"),
      run: null,
      runs: [],
      report: null,
      total: 0,
      truncated: false,
      creditsCharged: null,
    };
    await show();
    expect(
      screen.getByText("Listed plan limit: 100 pages. No recorded charge to show."),
    ).toBeTruthy();
    expect(screen.getByText(/Credits are reserved when the audit runs/)).toBeTruthy();
    expect(screen.getByText("Current balance: 250 credits.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/below 100 credits/);
  });
  it("cost preview: separates the last recorded charge and a low balance from the plan limit", async () => {
    state.role = "admin";
    state.balance = 5;
    state.audit = {
      site: site("verified"),
      run: null,
      runs: [],
      report: null,
      total: 0,
      truncated: false,
      creditsCharged: 12,
    };
    await show();
    expect(
      screen.getByText(/Last recorded audit charge: 12 credits\. Listed plan limit: 100 pages\./),
    ).toBeTruthy();
    expect(screen.getByText(/below 100 credits/)).toBeTruthy();
    expect(screen.getByText(/may not cover the reservation/)).toBeTruthy();
    expect(document.body.textContent).not.toContain("fail at once");
  });
  it("does not describe a failed latest run with no charge as a first audit", async () => {
    state.role = "admin";
    const failed = run("failed", { failureCode: "insufficient_credits" });
    state.audit = {
      site: site("verified"),
      run: failed,
      runs: [failed],
      report: null,
      total: 0,
      truncated: false,
      creditsCharged: null,
    };
    await show();
    expect(
      screen.getByText("Listed plan limit: 100 pages. No recorded charge to show."),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain("first audit of this site");
    expect(screen.getByRole("button", { name: "Start an audit" })).toBeEnabled();
  });
  it("cost preview: hides the balance when the read fails, never blocks the start", async () => {
    state.role = "admin";
    state.balance = new Error("db down");
    state.audit = {
      site: site("verified"),
      run: null,
      runs: [],
      report: null,
      total: 0,
      truncated: false,
    };
    await show();
    expect(document.body.textContent).not.toMatch(/Current balance/);
    expect(screen.getByRole("button", { name: "Start an audit" })).toBeTruthy();
  });
  it("cost preview: Arabic renders the cost preview", async () => {
    state.role = "admin";
    state.audit = {
      site: site("verified"),
      run: null,
      runs: [],
      report: null,
      total: 0,
      truncated: false,
    };
    await show("ar");
    expect(document.body.textContent).toContain("الحد المذكور للخطة: 100");
    expect(document.body.textContent).toContain("الرصيد الحالي: 250");
  });
  it("weekly schedule: an admin sees the toggle on a verified site, off by default", async () => {
    state.role = "admin";
    state.audit = {
      site: site("verified"),
      run: null,
      runs: [],
      report: null,
      total: 0,
      truncated: false,
      creditsCharged: null,
    };
    await show();
    expect(screen.getByRole("button", { name: "Turn weekly audit on" })).toBeTruthy();
    expect(screen.getByText(/Weekly audit: off/)).toBeTruthy();
  });
  it("weekly schedule: shows the on state and the turn-off button", async () => {
    state.role = "admin";
    state.audit = {
      site: site("verified", true),
      run: null,
      runs: [],
      report: null,
      total: 0,
      truncated: false,
      creditsCharged: null,
    };
    await show();
    expect(screen.getByRole("button", { name: "Turn weekly audit off" })).toBeTruthy();
    expect(screen.getByText(/Weekly audit: on/)).toBeTruthy();
  });
  it("weekly schedule: a viewer sees no toggle", async () => {
    state.audit = {
      site: site("verified"),
      run: null,
      runs: [],
      report: null,
      total: 0,
      truncated: false,
      creditsCharged: null,
    };
    await show();
    expect(screen.queryByRole("button", { name: /weekly audit/i })).toBeNull();
  });
  it.each(["en", "ar"] as const)("what changed labels in %s", async (lang) => {
    state.audit = {
      site: site("verified"),
      run: run("completed"),
      runs: [],
      report: {
        pagesWithFindings: 1,
        pagesWithHigh: 0,
        totalFindings: 1,
        bySeverity: { high: 0, medium: 1, low: 0, info: 0 },
        severityProvisional: false,
        groups: [
          {
            code: "title_missing",
            severity: "medium",
            category: "content",
            area: "seo",
            pages: 1,
            messageKey: "audit.finding.title_missing",
            sampleUrls: ["https://a.example.test/x"],
          },
        ],
      },
      total: 1,
      truncated: false,
      creditsCharged: 12,
      diff: {
        previousRunId: "r0",
        previousFinishedAt: new Date("2026-12-03T10:00:00Z"),
        pagesBefore: 10,
        pagesAfter: 12,
        totalBefore: 5,
        totalAfter: 7,
        newCodes: [
          { code: "title_missing", pages: 2 },
          { code: "http_status_404", pages: 3 },
        ],
        resolvedCodes: [
          { code: "canonical_missing", pages: 1 },
          { code: "fetch_timeout", pages: 4 },
          { code: "future_check", pages: 5 },
        ],
      },
    };
    await show(lang);
    const t = (key: string) => translate(lang, key);
    expect(screen.getByRole("heading", { name: t("audit.page.diff.title") })).toBeVisible();
    if (lang === "en") {
      expect(
        screen.getByText(/Pages checked: 10 then, 12 now\. Findings: 5 then, 7 now\./),
      ).toBeVisible();
    }
    const labels = {
      en: ["Found only in the latest audit", "Found only in the previous audit"],
      ar: ["مشكلات ظهرت في الفحص الأخير فقط", "مشكلات ظهرت في الفحص السابق فقط"],
    } as const;
    for (const label of labels[lang]) {
      expect(screen.getByText(label)).toBeVisible();
    }
    for (const [group, findings] of [
      [
        "new",
        [
          ["title_missing", 2],
          ["http_status", 3],
        ],
      ],
      [
        "resolved",
        [
          ["canonical_missing", 1],
          ["fetch_failed", 4],
          ["unknown", 5],
        ],
      ],
    ] as const) {
      const groupList = screen.getByText(t(`audit.page.diff.${group}`)).nextElementSibling;
      if (!(groupList instanceof HTMLElement)) throw new Error("missing findings list");
      const items = within(groupList).getAllByRole("listitem");
      expect(items).toHaveLength(findings.length);
      for (const [key, pages] of findings) {
        const label = t(`audit.finding.${key}`);
        expect(
          items.some(
            (item) =>
              item.textContent.includes(label) &&
              item.textContent.endsWith(`${t("audit.page.pagesAffected")}: ${String(pages)}`),
          ),
        ).toBe(true);
      }
    }
  });
  it("what changed: hidden when there is no previous completed run", async () => {
    state.audit = {
      site: site("verified"),
      run: run("completed"),
      runs: [],
      report: {
        pagesWithFindings: 0,
        pagesWithHigh: 0,
        totalFindings: 0,
        bySeverity: { high: 0, medium: 0, low: 0, info: 0 },
        severityProvisional: false,
        groups: [],
      },
      total: 0,
      truncated: false,
      creditsCharged: 12,
      diff: null,
    };
    await show();
    expect(screen.queryByText(/What changed since the previous audit/)).toBeNull();
  });
  it("an admin can start on a verified site", async () => {
    state.role = "admin";
    state.audit = empty("verified");
    await show();
    const button = screen.getByRole("button", { name: "Start an audit" });
    expect(button.hasAttribute("disabled")).toBe(false);
    const key = document.querySelector<HTMLInputElement>('input[name="key"]');
    expect(key?.value).toMatch(/^[0-9a-f-]{36}$/);
  });
  it("on a site that is not verified the button is disabled and says why", async () => {
    state.role = "owner";
    state.audit = empty("pending");
    await show();
    const button = screen.getByRole("button", { name: "Start an audit" });
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(screen.getAllByText(/Verify ownership of this site first/).length).toBeGreaterThan(0);
  });
  it("a waiting audit disables start, offers cancel and says it may stay waiting", async () => {
    state.role = "admin";
    state.audit = queued;
    await show();
    expect(screen.getByRole("button", { name: "Start an audit" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(screen.getByRole("button", { name: "Cancel audit" })).toBeTruthy();
    expect(screen.getByText(/If audits are not switched on yet/)).toBeTruthy();
  });
  it("a viewer gets no cancel button on a waiting audit", async () => {
    state.audit = queued;
    await show();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("shows a fixed message for a known error and ignores an unknown one", async () => {
    state.role = "admin";
    state.audit = empty("verified");
    await show("en", { error: "rate_limited" });
    expect(screen.getByRole("alert").textContent).toBe(
      "Too many audits requested. Try again later.",
    );
    document.body.innerHTML = "";
    await show("en", { error: "bogus" });
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("lists entitled audits and links only completed reports, with a bounded older link", async () => {
    state.audit = {
      ...empty("verified"),
      run: run("failed", { failureCode: "time_limit" }),
      runs: [run("failed", { id: "a" }), run("completed", { id: "b" })],
      history: { older: "b", pastFirstPage: false },
    };
    await show();
    expect(screen.getByText("Audit history")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Older audits" })).toHaveAttribute(
      "href",
      expect.stringContaining("?before=b#audit-history-title"),
    );
    expect(screen.getByRole("link", { name: "View report" })).toHaveAttribute(
      "href",
      expect.stringContaining("?auditRun=b#report-title"),
    );
    expect(screen.getByText("Did not finish", { selector: "strong" })).toBeTruthy();
    expect(screen.getByText("Finished", { selector: "strong" })).toBeTruthy();
  });
  it("shows a return link and no write controls when viewing an older report", async () => {
    state.role = "admin";
    state.audit = { ...empty("verified"), historical: true, run: run("completed") };
    await show();
    expect(screen.getByRole("link", { name: "Back to the latest audit" })).toHaveAttribute(
      "href",
      expect.stringMatching(/\/audit$/),
    );
    expect(screen.queryByRole("button", { name: "Start an audit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cancel audit" })).toBeNull();
    expect(document.querySelector("form")).toBeNull();
  });

  it("keeps a recovery link on an empty older page and no link on free history", async () => {
    state.audit = { ...empty("verified"), history: { older: null, pastFirstPage: true } };
    await show();
    expect(screen.getByRole("link", { name: "Newest audits" })).toBeVisible();
    expect(screen.getByText("No older saved audits on this page.")).toBeVisible();
    document.body.innerHTML = "";
    state.audit = { ...empty("verified"), runs: [run("completed")] };
    await show();
    expect(screen.queryByText("Audit history")).toBeNull();
    expect(screen.queryByRole("link", { name: "View report" })).toBeNull();
  });

  it("renders in Arabic with the start button", async () => {
    state.role = "admin";
    state.audit = empty("verified");
    await show("ar");
    expect(screen.getByRole("button", { name: "ابدأ فحصاً" })).toBeTruthy();
  });
});
