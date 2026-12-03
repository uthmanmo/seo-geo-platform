import { isRouteAllowed, type NavItem } from "@seo-geo/core/flags";
import { notFound } from "next/navigation";

const NAV: NavItem[] = [{ href: "/geo", flag: "geo" }];

export default function GeoPage(): React.ReactNode {
  if (!isRouteAllowed("/geo", NAV)) notFound();
  return null;
}
