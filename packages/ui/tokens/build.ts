import { colorTokens } from "./contrast.js";
import breakpoints from "./breakpoints.json" with { type: "json" };
import motion from "./motion.json" with { type: "json" };
import radius from "./radius.json" with { type: "json" };
import space from "./space.json" with { type: "json" };
import shadow from "./shadow.json" with { type: "json" };
import z from "./z.json" with { type: "json" };

function block(selector: string, theme: "light" | "dark"): string {
  const lines = Object.entries(colorTokens[theme]).map(
    ([token, value]) => `  --${token}: ${value};`,
  );
  lines.push(`  --shadow-layer: ${shadow[theme].layer};`);
  return `${selector} {\n${lines.join("\n")}\n}`;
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
    "",
  ].join("\n");
}
