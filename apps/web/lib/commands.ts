import { normalizeArabic } from "@seo-geo/i18n/normalize";

export interface AppCommand {
  id: string;
  label: string;
  href: string;
  permission?: string;
}

const MATCH: Parameters<typeof normalizeArabic>[1] = { taMarbuta: "ha" };

export function visibleCommands(
  commands: readonly AppCommand[],
  granted: ReadonlySet<string>,
): AppCommand[] {
  return commands.filter(
    (command) => command.permission === undefined || granted.has(command.permission),
  );
}

/** Matching only. The label shown in the list is the original string. */
export function matchCommands<T extends { label: string }>(
  commands: readonly T[],
  query: string,
): T[] {
  const needle = normalizeArabic(query, MATCH).trim();
  if (needle.length === 0) return [...commands];
  return commands.filter((command) => normalizeArabic(command.label, MATCH).includes(needle));
}

export const APP_COMMANDS: readonly AppCommand[] = [
  { id: "today", label: "Today", href: "/today" },
  { id: "sites", label: "Sites", href: "/sites" },
  { id: "add-site", label: "إضافة موقع", href: "/sites/new", permission: "sites.write" },
];
