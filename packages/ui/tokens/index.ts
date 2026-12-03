import breakpoints from "./breakpoints.json" with { type: "json" };
import { colorTokens } from "./contrast.js";
import motion from "./motion.json" with { type: "json" };
import radius from "./radius.json" with { type: "json" };
import space from "./space.json" with { type: "json" };
import shadow from "./shadow.json" with { type: "json" };
import observatory from "./themes/observatory.json" with { type: "json" };
import signal from "./themes/signal.json" with { type: "json" };
import z from "./z.json" with { type: "json" };

export const tokens = {
  color: colorTokens,
  space,
  radius,
  shadow,
  z,
  breakpoints,
  motion,
  themes: { observatory, signal },
} as const;

export type ColorToken = keyof typeof colorTokens.light;
export type ThemeName = keyof typeof colorTokens;

export { contrastRatio, failingPairs, part1Report, requiredPairs, themeColor } from "./contrast.js";
export { renderTokensCss } from "./build.js";
