import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const staff = { value: false, flagsAllowed: false };
vi.mock("../../../../lib/admin-flag-defaults-server", () => ({
  canReadAdminFlagDefaults: vi.fn(() => Promise.resolve(staff.flagsAllowed)),
  loadAdminFlagDefaults: vi.fn(() =>
    Promise.resolve(
      staff.flagsAllowed
        ? {
            source: "code_defaults",
            flags: [
              { name: "geo", defaultEnabled: true },
              { name: "reports", defaultEnabled: false },
            ],
          }
        : null,
    ),
  ),
}));
vi.mock("../../../../lib/staff", () => ({
  currentUserIsStaff: () => Promise.resolve(staff.value),
  getStaffSession: () =>
    Promise.resolve(staff.value ? { userId: "u1", emailVerified: true } : null),
}));
vi.mock("../../../../lib/tenancy-service", () => ({
  getWorkspaceService: () => ({ listWorkspaces: () => Promise.resolve([]) }),
}));
vi.mock("../../../../lib/job-overview", () => ({
  loadJobOverview: vi.fn(() => Promise.resolve({ kind: "unavailable" })),
}));
vi.mock("../../../../lib/session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../../lib/session")>()),
  getSession: vi.fn(() => Promise.resolve({ userId: "u1", emailVerified: true })),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => "/en/admin",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import {
  canReadAdminFlagDefaults,
  loadAdminFlagDefaults,
} from "../../../../lib/admin-flag-defaults-server";
import { loadJobOverview } from "../../../../lib/job-overview";
import { getSession } from "../../../../lib/session";
import AdminHome from "./page";
import AdminAudit from "./audit/page";
import AdminFlags from "./flags/page";
import AdminJobs from "./jobs/page";
import AdminUsers from "./users/page";
import AdminWorkspaces from "./workspaces/page";

const pages = {
  home: AdminHome,
  audit: AdminAudit,
  flags: AdminFlags,
  jobs: AdminJobs,
  users: AdminUsers,
  workspaces: AdminWorkspaces,
} as const;

// A page also receives searchParams in older call shapes: the old fixture parameter must do nothing.
const props = {
  params: Promise.resolve({ locale: "en" }),
  searchParams: Promise.resolve({ staff: "1" }),
};

describe("admin pages need a real staff user", () => {
  beforeEach(() => {
    staff.value = false;
    staff.flagsAllowed = false;
    vi.clearAllMocks();
  });

  it.each(Object.entries(pages))(
    "%s is not found for a user who is not staff, even with ?staff=1",
    async (_name, Page) => {
      await expect((Page as (p: typeof props) => Promise<unknown>)(props)).rejects.toThrow(
        "NEXT_NOT_FOUND",
      );
    },
  );

  it.each(Object.entries(pages))("%s renders for a staff user", async (_name, Page) => {
    staff.value = true;
    staff.flagsAllowed = true;
    const tree = await (Page as (p: typeof props) => Promise<React.ReactElement>)(props);
    const { container } = render(tree);
    expect(container.querySelector("main, nav")).not.toBeNull();
  });

  it.each([AdminHome, AdminAudit, AdminJobs, AdminUsers, AdminWorkspaces])(
    "keeps other menu entries but hides Flags for otherwise-authorized staff",
    async (Page) => {
      staff.value = true;
      const view = render(await Page(props));
      const links = [...view.getByRole("navigation").querySelectorAll("a")];
      expect(links.map((link) => link.getAttribute("href"))).toEqual([
        "/en/admin/users",
        "/en/admin/workspaces",
        "/en/admin/jobs",
        "/en/admin/audit",
      ]);
      expect(canReadAdminFlagDefaults).toHaveBeenCalledExactlyOnceWith({
        userId: "u1",
        emailVerified: true,
      });
    },
  );

  it.each([
    ["en", "Feature flags"],
    ["ar", "مفاتيح الميزات"],
  ])(
    "shows the localized Flags link only on a positive server decision (%s)",
    async (locale, title) => {
      staff.value = true;
      staff.flagsAllowed = true;
      const view = render(await AdminHome({ params: Promise.resolve({ locale }) }));
      expect(view.getByRole("link", { name: title })).toHaveAttribute(
        "href",
        `/${locale}/admin/flags`,
      );
    },
  );

  it("denies the Flags read for staff without a confirmed role and session proof", async () => {
    staff.value = true;
    await expect(AdminFlags(props)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(loadAdminFlagDefaults).toHaveBeenCalledTimes(1);
  });

  it("shows clearly labeled defaults and no flag controls", async () => {
    staff.flagsAllowed = true;
    const { container, getByText } = render(await AdminFlags(props));
    expect(getByText("Code defaults only. This page does not show live flag values.")).toBeTruthy();
    expect(getByText("On by default")).toBeTruthy();
    expect(container.querySelector('a[href="/en/admin/flags"]')).not.toBeNull();
    expect(loadAdminFlagDefaults).toHaveBeenCalledTimes(1);
    expect(canReadAdminFlagDefaults).not.toHaveBeenCalled();
    expect(getByText("Off by default")).toBeTruthy();
    expect(container.querySelector("form, input, select, button, [role=switch]")).toBeNull();
  });

  it("uses the bound staff identity for the Jobs read with no second session lookup", async () => {
    staff.value = true;
    await AdminJobs(props);
    expect(loadJobOverview).toHaveBeenCalledExactlyOnceWith("u1");
    expect(getSession).not.toHaveBeenCalled();
  });

  it("does not read job counts without a verified staff session", async () => {
    await expect(AdminJobs(props)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(loadJobOverview).not.toHaveBeenCalled();
    expect(canReadAdminFlagDefaults).not.toHaveBeenCalled();
  });

  it("an unknown locale is not found even for staff", async () => {
    staff.value = true;
    await expect(AdminJobs({ params: Promise.resolve({ locale: "xx" }) })).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
  });
});
