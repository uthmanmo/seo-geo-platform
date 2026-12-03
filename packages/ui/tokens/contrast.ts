import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import colorJson from "./color.json" with { type: "json" };

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface ContrastFailure {
  name: string;
  ratio: number;
  min: number;
}

const here = dirname(fileURLToPath(import.meta.url));

export function readJson(name: string): unknown {
  return JSON.parse(readFileSync(join(here, name), "utf8"));
}

export const colorTokens: { light: Record<string, string>; dark: Record<string, string> } =
  colorJson;

function channel(hex: string, start: number): number {
  const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const normalized = hex.replace("#", "");
  return (
    0.2126 * channel(normalized, 0) +
    0.7152 * channel(normalized, 2) +
    0.0722 * channel(normalized, 4)
  );
}

/** WCAG 2.x contrast ratio. https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio */
export function contrastRatio(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

export function themeColor(theme: "light" | "dark", token: string): string {
  const value = colorTokens[theme][token];
  if (value === undefined) {
    throw new Error(`missing ${theme} color token ${token}`);
  }
  return value;
}

interface Pair {
  name: string;
  fg: string;
  bg: string;
  min: number;
}

function pair(
  name: string,
  theme: "light" | "dark",
  fgToken: string,
  bgToken: string,
  min: number,
): Pair {
  return {
    name,
    fg: themeColor(theme, fgToken),
    bg: themeColor(theme, bgToken),
    min,
  };
}

const TEXT = 4.5;
const UI = 3;

/** Pairs the gate must pass. Decorative chart colors are not text pairs. */
export function requiredPairs(): Pair[] {
  const lightText = ["bg", "surface-1", "surface-2", "mist-1", "mist-2", "mist-3"] as const;
  const pairs: Pair[] = [];
  for (const bg of lightText) {
    pairs.push(pair(`light ink on ${bg}`, "light", "ink", bg, TEXT));
  }
  for (const bg of ["bg", "surface-1", "surface-2", "mist-2"] as const) {
    pairs.push(pair(`light ink-muted on ${bg}`, "light", "ink-muted", bg, TEXT));
  }
  pairs.push(
    pair("light ink-subtle on bg", "light", "ink-subtle", "bg", TEXT),
    pair("light action text", "light", "action-text", "action-bg", TEXT),
    pair("light violet-600 on bg", "light", "violet-600", "bg", TEXT),
    pair("light violet-600 on mist-1", "light", "violet-600", "mist-1", TEXT),
    pair("light mint-700 on bg", "light", "mint-700", "bg", TEXT),
    pair("light blue-600 on bg", "light", "blue-600", "bg", TEXT),
    pair("light blue-600 on surface-1", "light", "blue-600", "surface-1", TEXT),
    pair("light danger on bg", "light", "danger", "bg", TEXT),
    pair("light warning on bg", "light", "warning-text", "bg", TEXT),
    pair("light accent-warm on bg", "light", "accent-warm", "bg", TEXT),
    pair("light ink on violet-300", "light", "ink", "violet-300", TEXT),
    pair("light ink on violet-400", "light", "ink", "violet-400", TEXT),
    pair("light ink on mint-400", "light", "ink", "mint-400", TEXT),
    pair("light focus on bg", "light", "focus-ring", "bg", UI),
  );
  const night = ["bg", "surface-1", "surface-2"] as const;
  const nightText = [
    "ink",
    "ink-muted",
    "ink-subtle",
    "violet-600",
    "mint-700",
    "blue-600",
    "success",
    "info",
    "danger",
    "warning-text",
    "accent-warm",
  ] as const;
  for (const bg of night) {
    for (const fg of nightText) {
      pairs.push(pair(`dark ${fg} on ${bg}`, "dark", fg, bg, TEXT));
    }
    pairs.push(pair(`dark focus on ${bg}`, "dark", "focus-ring", bg, UI));
  }
  pairs.push(pair("dark action text", "dark", "action-text", "action-bg", TEXT));
  return pairs;
}

export function failingPairs(pairs: readonly Pair[]): ContrastFailure[] {
  const failures: ContrastFailure[] = [];
  for (const item of pairs) {
    const ratio = contrastRatio(item.fg, item.bg);
    if (ratio < item.min) {
      failures.push({ name: item.name, ratio, min: item.min });
    }
  }
  return failures;
}

/** Part 1 §3.1 hexes. Reported, not adopted. Superseded by palette v2. */
export function part1Report(): ContrastFailure[] {
  const samples: Pair[] = [
    { name: "part1 text dark", fg: "#EEF1FF", bg: "#0A0E1F", min: TEXT },
    { name: "part1 text light", fg: "#12162B", bg: "#F7F8FD", min: TEXT },
    { name: "part1 muted dark", fg: "#A5ADD6", bg: "#0A0E1F", min: TEXT },
    { name: "part1 muted light", fg: "#555C82", bg: "#F7F8FD", min: TEXT },
    { name: "part1 brand light as text", fg: "#5B3FE0", bg: "#F7F8FD", min: TEXT },
    { name: "part1 brand dark as text", fg: "#7C5CFF", bg: "#0A0E1F", min: TEXT },
    { name: "part1 success light", fg: "#0F9F6E", bg: "#F7F8FD", min: TEXT },
    { name: "part1 danger light", fg: "#D6304B", bg: "#F7F8FD", min: TEXT },
    { name: "part1 warning light", fg: "#B7791F", bg: "#F7F8FD", min: TEXT },
    { name: "part1 coral light", fg: "#E5503F", bg: "#F7F8FD", min: TEXT },
  ];
  return failingPairs(samples);
}
