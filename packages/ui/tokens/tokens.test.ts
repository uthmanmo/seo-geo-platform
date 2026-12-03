import { describe, expect, it } from "vitest";
import { renderTokensCss } from "./build";
import { contrastRatio, failingPairs, requiredPairs, themeColor } from "./contrast";
import { tokens } from "./index";

describe("design tokens", () => {
  it("defines every color token in both themes", () => {
    const light = Object.keys(tokens.color.light).sort();
    const dark = Object.keys(tokens.color.dark).sort();
    expect(dark).toEqual(light);
    for (const name of light) {
      const lightValue = tokens.color.light[name];
      const darkValue = tokens.color.dark[name];
      if (lightValue === undefined || darkValue === undefined) {
        throw new Error(`missing color token ${name}`);
      }
      expect(lightValue).toMatch(/^#[0-9A-F]{6}$/);
      expect(darkValue).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("matches the motion spec durations and easings", () => {
    expect(tokens.motion.duration).toEqual({
      instant: 100,
      fast: 160,
      base: 240,
      slow: 400,
      expressive: 800,
      hero: 1200,
    });
    expect(tokens.motion.easing.standard).toBe("cubic-bezier(0.2, 0, 0, 1)");
    expect(tokens.motion.easing.enter).toBe("cubic-bezier(0, 0, 0, 1)");
    expect(tokens.motion.easing.exit).toBe("cubic-bezier(0.3, 0, 1, 1)");
    expect(tokens.motion.spring.gentle).toEqual({ stiffness: 260, damping: 30, mass: 1 });
    expect(tokens.motion.stagger).toEqual({ step: 40, max: 8 });
    expect(tokens.motion.scale.press).toBe(0.98);
  });

  it("aliases observatory to the night theme and signal to the light ink action", () => {
    expect(tokens.themes.observatory.aliasOf).toBe("dark");
    expect(themeColor("dark", "bg")).toBe("#070A17");
    expect(themeColor("dark", "surface-1")).toBe("#0D1226");
    expect(tokens.themes.signal.aliasOf).toBe("light");
    expect(tokens.themes.signal.action).toBe("ink");
    expect(themeColor("light", "action-bg")).toBe(themeColor("light", "ink"));
    expect(tokens.themes.signal.warmAccent).toBe("accent-warm");
    expect(themeColor("dark", "danger")).toBe("#FF6B7D");
    expect(themeColor("dark", "warning-text")).toBe("#E8B15A");
    expect(themeColor("light", "danger")).toBe("#B42335");
    expect(themeColor("light", "warning-text")).toBe("#8A5A00");
  });

  it("passes WCAG AA for the required text and focus pairs", () => {
    const failures = failingPairs(requiredPairs());
    expect(failures).toEqual([]);
  });

  it("fails the gate when a pair is below AA", () => {
    const ratio = contrastRatio("#777777", "#FFFFFF");
    expect(ratio).toBeLessThan(4.5);
    const failures = failingPairs([{ name: "fixture", fg: "#777777", bg: "#FFFFFF", min: 4.5 }]);
    expect(failures).toHaveLength(1);
  });

  it("emits light and night CSS variables", () => {
    const css = renderTokensCss();
    expect(css).toContain("--bg: #FFFFFF;");
    expect(css).toContain('[data-scene="night"]');
    expect(css).toContain("--bg: #070A17;");
    expect(css).toContain("--duration-fast: 160ms;");
    expect(css).toContain("--bp-lg: 1024px;");
  });
});
