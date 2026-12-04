import { describe, expect, it } from "vitest";
import { isRouteAllowed, visibleNav, type NavItem } from "./flags.ts";

const items: NavItem[] = [
  { href: "/today" },
  { href: "/sites" },
  { href: "/geo", flag: "geo" },
  { href: "/reports", flag: "reports" },
];

describe("flags", () => {
  it("hides flagged items and refuses their routes", () => {
    expect(visibleNav(items).map((item) => item.href)).toEqual(["/today", "/sites"]);
    expect(isRouteAllowed("/geo", items)).toBe(false);
    expect(isRouteAllowed("/today", items)).toBe(true);
  });
});
