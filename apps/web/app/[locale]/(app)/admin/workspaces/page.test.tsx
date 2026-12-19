import { render } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import AdminWorkspacesPage from "./page";

const boundary = vi.hoisted(() => ({
  session: vi.fn(),
  staffQuery: vi.fn(),
  list: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("../../../../../lib/session", () => ({ getSession: boundary.session }));
vi.mock("../../../../../lib/db-pool", () => ({ getPool: () => ({ query: boundary.staffQuery }) }));
vi.mock("../../../../../lib/tenancy-service", () => ({
  getWorkspaceService: () => ({ listWorkspaces: boundary.list }),
}));
const staff = { userId: "fixture-staff", emailVerified: true };
const page = (locale = "en") => AdminWorkspacesPage({ params: Promise.resolve({ locale }) });

beforeEach(() => {
  vi.resetAllMocks();
  boundary.session.mockResolvedValue(staff);
  boundary.staffQuery.mockResolvedValue({ rows: [{ staff: true }] });
  boundary.list.mockResolvedValue([]);
});

it.each([null, { ...staff, emailVerified: false }])(
  "does not read for an absent or unverified session",
  async (session) => {
    boundary.session.mockResolvedValue(session);
    await expect(page()).rejects.toThrow("NOT_FOUND");
    expect(boundary.staffQuery).not.toHaveBeenCalled();
    expect(boundary.list).not.toHaveBeenCalled();
  },
);

it("does not query tenant data when staff is denied or cannot be verified", async () => {
  boundary.staffQuery
    .mockResolvedValueOnce({ rows: [{ staff: false }] })
    .mockRejectedValueOnce(new Error("fixture unavailable"));
  await expect(page()).rejects.toThrow("NOT_FOUND");
  await expect(page()).rejects.toThrow("NOT_FOUND");
  expect(boundary.list).not.toHaveBeenCalled();
});

it("queries only the trusted session identity and opens their normal workspace dashboard", async () => {
  boundary.list.mockResolvedValue([
    { id: "fixture-a", slug: "fictional", name: "Fictional workspace", role: "member" },
  ]);
  const view = render(await page());
  expect(boundary.staffQuery).toHaveBeenCalledExactlyOnceWith("select auth_is_staff($1) as staff", [
    staff.userId,
  ]);
  expect(boundary.list).toHaveBeenCalledExactlyOnceWith(staff.userId);
  expect(view.getByRole("rowheader", { name: "Fictional workspace" })).toBeVisible();
  expect(view.getByRole("cell", { name: "Editor" })).toBeVisible();
  expect(view.getByRole("link", { name: "Fictional workspace" })).toHaveAttribute(
    "href",
    "/en/w/fictional/today",
  );
  expect(view.queryByRole("button")).not.toBeInTheDocument();
});

it("uses the active locale and only links eligible stored slugs", async () => {
  boundary.list.mockResolvedValue([
    { id: "fixture-a", slug: "fictional-shop", name: "المتجر", role: "viewer" },
    { id: "fixture-b", slug: "not-a-route/", name: "مساحة قديمة", role: "owner" },
  ]);
  const view = render(await page("ar"));
  expect(view.getByRole("link", { name: "المتجر" })).toHaveAttribute(
    "href",
    "/ar/w/fictional-shop/today",
  );
  expect(view.getByRole("rowheader", { name: "مساحة قديمة" })).toBeVisible();
  expect(view.queryByRole("link", { name: "مساحة قديمة" })).not.toBeInTheDocument();
});

it("distinguishes an empty list from unavailable data in Arabic, without printing errors", async () => {
  const empty = render(await page("ar"));
  expect(empty.getByText("أنت لست عضوًا في أي مساحة عمل.")).toBeVisible();
  empty.unmount();
  boundary.list.mockRejectedValueOnce(new Error("internal fixture diagnostic"));
  const failed = render(await page("ar"));
  expect(failed.getByRole("status")).toHaveTextContent("قائمة مساحات العمل غير متاحة.");
  expect(failed.queryByText("internal fixture diagnostic")).not.toBeInTheDocument();
});
