/** File-backed flags for P0. A hidden item is not rendered and its route is refused. */
export const flags = {
  geo: false,
  reports: false,
  /** US-1.5 public free tools (AI readiness). Off everywhere until the owner says go. */
  freeTools: false,
  /** M2 integrations: not mounted or enabled. */
  gscConnect: false,
  ga4Connect: false,
} as const;

export type FlagName = keyof typeof flags;

export interface NavItem {
  href: string;
  flag?: FlagName;
}

export function isFlagEnabled(name: FlagName): boolean {
  return flags[name];
}

export function visibleNav(items: readonly NavItem[]): NavItem[] {
  return items.filter((item) => item.flag === undefined || isFlagEnabled(item.flag));
}

export function isRouteAllowed(href: string, items: readonly NavItem[]): boolean {
  const item = items.find((entry) => entry.href === href);
  if (item === undefined) return true;
  return item.flag === undefined || isFlagEnabled(item.flag);
}
