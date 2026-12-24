import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MfaLabels } from "../../../../../../components/mfa-section";
import SettingsPage from "./page";

const state: {
  slugs: string[];
  data: unknown;
  calls: { update: unknown[]; revoke: unknown[] };
} = { slugs: ["acme"], data: null, calls: { update: [], revoke: [] } };

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
const limit = { ok: true, seen: [] as string[] };
vi.mock("../../../../../../lib/rate-limits", () => ({
  RULES: { profileSave: { name: "profile.save" }, sessionRevoke: { name: "session.revoke" } },
  withinLimit: (rule: { name: string }, userId: string) => {
    limit.seen.push(`${rule.name}:${userId}`);
    return Promise.resolve(limit.ok);
  },
}));
vi.mock("../../../../../../lib/session", () => ({
  getSession: () => Promise.resolve({ userId: "u1", emailVerified: true }),
}));
vi.mock("../../../../../../lib/tenancy-service", () => ({
  getWorkspaceService: () => ({
    listWorkspaces: () =>
      Promise.resolve(
        state.slugs.map((slug) => ({ id: `id-${slug}`, name: slug, slug, role: "member" })),
      ),
  }),
}));
vi.mock("../../../../../../lib/settings-data", () => ({
  loadSettings: () => Promise.resolve(state.data),
  readSessionToken: () => Promise.resolve("tok"),
}));
vi.mock("../../../../../../lib/auth-service", () => ({
  getAuthServer: () => ({
    service: {
      updateProfile: (_t: string, input: unknown) => {
        state.calls.update.push(input);
        return Promise.resolve({ ok: true });
      },
      revokeSessionById: (_t: string, id: unknown) => {
        state.calls.revoke.push(id);
        return Promise.resolve(true);
      },
    },
  }),
}));

// Pass through to the real component while observing the label for the codes-only stage.
const mfa = vi.hoisted(() => ({
  enabled: false,
  labels: [] as MfaLabels[],
  calls: [] as string[],
}));
vi.mock("../../../../../../components/mfa-section", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../../../components/mfa-section")>();
  return {
    MfaSection: ({ labels }: { labels: MfaLabels }) => {
      mfa.labels.push(labels);
      return <actual.MfaSection labels={labels} />;
    },
  };
});
vi.mock("../../../../../../lib/auth-client", () => ({
  postAuth: (action: string) => {
    mfa.calls.push(action);
    if (action !== "mfa-status") throw new Error("The render fixture only permits status reads");
    return Promise.resolve({ status: 200, enabled: mfa.enabled });
  },
}));

const rawAgent = "Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0";

const data = {
  preferences: { displayName: "Sara", locale: "en", numberingSystem: "latn" },
  sessions: [
    {
      sessionId: "s-now",
      userAgent: rawAgent,
      lastSeenAt: new Date("2026-12-04T10:00:00Z"),
      current: true,
    },
    {
      sessionId: "s-old",
      userAgent: null,
      lastSeenAt: new Date("2026-12-01T10:00:00Z"),
      current: false,
    },
  ],
};

describe("settings page", () => {
  beforeEach(() => {
    state.slugs = ["acme"];
    state.data = data;
    mfa.enabled = false;
    mfa.labels = [];
    mfa.calls = [];
    state.calls = { update: [], revoke: [] };
  });

  it("shows the profile form filled in and a revoke button only for other sessions", async () => {
    render(await SettingsPage({ params: Promise.resolve({ locale: "en", ws: "acme" }) }));
    expect(screen.getByDisplayValue("Sara")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Sign out" })).toHaveLength(1);
    const current = screen.getByText("This device").closest("li");
    expect(current).toHaveTextContent("Firefox · Linux");
    expect(current).not.toHaveTextContent(rawAgent);
    expect(current?.querySelector("form")).toBeNull();
    expect(screen.getByText("Unknown device")).toBeTruthy();
  });

  it.each([
    ["en", "Download codes", "Create new recovery codes", "Your old codes will stop working."],
    ["ar", "تنزيل الرموز", "إنشاء رموز استرداد جديدة", "ستتوقف الرموز القديمة عن العمل."],
  ])(
    "passes the translated recovery labels and renders the enabled controls in %s",
    async (locale, download, regenerate, warning) => {
      mfa.enabled = true;
      render(await SettingsPage({ params: Promise.resolve({ locale, ws: "acme" }) }));
      expect(await screen.findByRole("button", { name: regenerate })).toBeInTheDocument();
      expect(screen.getByLabelText(warning)).toBeInTheDocument();
      expect(mfa.labels[0]?.recoveryDownload).toBe(download);
      expect(screen.queryByRole("button", { name: download })).not.toBeInTheDocument();
      expect(mfa.calls).toEqual(["mfa-status"]);
    },
  );

  it("is a 404 for a workspace the user does not belong to", async () => {
    await expect(
      SettingsPage({ params: Promise.resolve({ locale: "en", ws: "other" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("shows an error, not an empty form, when settings cannot be read", async () => {
    state.data = null;
    render(await SettingsPage({ params: Promise.resolve({ locale: "en", ws: "acme" }) }));
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("renders Arabic with Arabic copy", async () => {
    render(await SettingsPage({ params: Promise.resolve({ locale: "ar", ws: "acme" }) }));
    expect(screen.getAllByText("آخر نشاط", { exact: false }).length).toBeGreaterThan(0);
    expect(screen.getByText("Firefox · Linux").tagName).toBe("BDI");
    expect(screen.getByText("جهاز غير معروف")).toBeInTheDocument();
  });
});

describe("settings actions", () => {
  beforeEach(() => {
    state.slugs = ["acme"];
    state.calls = { update: [], revoke: [] };
    limit.ok = true;
    limit.seen = [];
  });

  it("save sends the form to the service and moves to the chosen language", async () => {
    const { saveProfileAction } = await import("./actions");
    const form = new FormData();
    form.set("displayName", "Lina");
    form.set("locale", "ar");
    form.set("numberingSystem", "arab");
    await expect(saveProfileAction("en", "acme", { status: "idle" }, form)).rejects.toThrow(
      "REDIRECT /ar/w/acme/settings?saved=1",
    );
    expect(state.calls.update).toEqual([
      { displayName: "Lina", locale: "ar", numberingSystem: "arab" },
    ]);
  });

  it("neither action reaches the service for a workspace the user is not in", async () => {
    const { saveProfileAction, revokeSessionAction } = await import("./actions");
    const form = new FormData();
    form.set("sessionId", "s-old");
    await expect(saveProfileAction("en", "other", { status: "idle" }, form)).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
    await expect(revokeSessionAction("en", "other", form)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(state.calls).toEqual({ update: [], revoke: [] });
  });

  it("revoke passes the session id from the form and returns to the page", async () => {
    const { revokeSessionAction } = await import("./actions");
    const form = new FormData();
    form.set("sessionId", "s-old");
    await expect(revokeSessionAction("en", "acme", form)).rejects.toThrow(
      "REDIRECT /en/w/acme/settings",
    );
    expect(state.calls.revoke).toEqual(["s-old"]);
  });

  it("over the limit, save changes nothing and says so; revoke goes back with a flag", async () => {
    limit.ok = false;
    const { saveProfileAction, revokeSessionAction } = await import("./actions");
    const form = new FormData();
    form.set("displayName", "Lina");
    form.set("locale", "en");
    form.set("numberingSystem", "latn");
    expect(await saveProfileAction("en", "acme", { status: "idle" }, form)).toEqual({
      status: "rateLimited",
    });
    form.set("sessionId", "s-old");
    await expect(revokeSessionAction("en", "acme", form)).rejects.toThrow(
      "REDIRECT /en/w/acme/settings?error=rateLimited",
    );
    expect(state.calls).toEqual({ update: [], revoke: [] });
    expect(limit.seen).toEqual(["profile.save:u1", "session.revoke:u1"]);
  });
});
