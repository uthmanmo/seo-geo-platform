import { colorTokens } from "./contrast";
import breakpoints from "./breakpoints.json" with { type: "json" };
import motion from "./motion.json" with { type: "json" };
import radius from "./radius.json" with { type: "json" };
import space from "./space.json" with { type: "json" };
import shadow from "./shadow.json" with { type: "json" };
import z from "./z.json" with { type: "json" };
import prism from "./prism.json" with { type: "json" };
import radar from "./radar.json" with { type: "json" };
import prismDark from "./prism-dark.json" with { type: "json" };

function block(selector: string, theme: "light" | "dark"): string {
  const lines = Object.entries(colorTokens[theme]).map(
    ([token, value]) => `  --${token}: ${value};`,
  );
  lines.push(`  --shadow-layer: ${shadow[theme].layer};`);
  return `${selector} {\n${lines.join("\n")}\n}`;
}

/** v4 "Prism Motion" tokens (docs/design/v4-prism-motion-spec.md section 3), light theme only. */
function prismBlock(): string {
  const lines: string[] = [];
  for (const [token, value] of Object.entries(prism.color)) {
    lines.push(`  --prism-${token}: ${value};`);
  }
  for (const [token, value] of Object.entries(prism.radius)) {
    lines.push(`  --prism-radius-${token}: ${String(value)}px;`);
  }
  for (const [token, value] of Object.entries(prism.shadow)) {
    lines.push(`  --prism-shadow-${token}: ${value};`);
  }
  for (const [token, value] of Object.entries(prism.gradient)) {
    lines.push(`  --prism-gradient-${token}: ${value};`);
  }
  lines.push(`  --prism-ease: ${prism.ease};`);
  return `:root {\n${lines.join("\n")}\n}`;
}

/** Dark overrides for the prism tokens (marketing home v3 spec section 2). Only what changes. */
function prismDarkBlock(): string {
  const lines: string[] = [];
  for (const [token, value] of Object.entries(prismDark.color)) {
    lines.push(`  --prism-${token}: ${value};`);
  }
  for (const [token, value] of Object.entries(prismDark.shadow)) {
    lines.push(`  --prism-shadow-${token}: ${value};`);
  }
  for (const [token, value] of Object.entries(prismDark.gradient)) {
    lines.push(`  --prism-gradient-${token}: ${value};`);
  }
  return `:root[data-theme="dark"] {\n${lines.join("\n")}\n}`;
}

/** Radar section colours (marketing home v3 spec section 2). Same in both themes. */
function radarBlock(): string {
  const lines = Object.entries(radar).map(([token, value]) => `  --radar-${token}: ${value};`);
  return `:root {\n${lines.join("\n")}\n}`;
}

export function renderTokensCss(): string {
  const shared: string[] = [];
  for (const [token, value] of Object.entries(space))
    shared.push(`  --space-${token}: ${String(value)}px;`);
  for (const [token, value] of Object.entries(radius)) {
    shared.push(`  --radius-${token}: ${String(value)}px;`);
  }
  for (const [token, value] of Object.entries(z)) shared.push(`  --z-${token}: ${String(value)};`);
  for (const [token, value] of Object.entries(breakpoints)) {
    shared.push(`  --bp-${token}: ${String(value.min)}px;`);
  }
  for (const [token, value] of Object.entries(motion.duration)) {
    shared.push(`  --duration-${token}: ${String(value)}ms;`);
  }
  for (const [token, value] of Object.entries(motion.easing)) {
    shared.push(`  --ease-${token}: ${value};`);
  }
  return [
    "/* Generated from packages/ui/tokens. Do not edit. */",
    block(':root, [data-theme="light"]', "light"),
    block('[data-theme="dark"], [data-scene="night"]', "dark"),
    `:root {\n${shared.join("\n")}\n}`,
    prismBlock(),
    prismDarkBlock(),
    radarBlock(),
    "",
  ].join("\n");
}
