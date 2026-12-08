import { describe, expect, it } from "vitest";
import { renderTokensCss } from "./build";
import { contrastRatio } from "./contrast";
import prism from "./prism.json" with { type: "json" };

const c = prism.color;

describe("prism tokens (v4 spec section 3)", () => {
  it("emits the prism variables without touching the existing themes", () => {
    const css = renderTokensCss();
    expect(css).toContain("--prism-accent: #635BFF;");
    expect(css).toContain("--prism-radius-card: 16px;");
    expect(css).toContain("--prism-gradient-brand:");
    expect(css).toContain("--prism-gradient-page:");
    expect(css).toContain("--ink:");
  });

  it("text pairs used by the spec pass WCAG AA (4.5:1)", () => {
    const pairs: [string, string, string][] = [
      ["fg on bg", c.fg, c.bg],
      ["muted on bg", c.muted, c.bg],
      ["muted on track", c.muted, c.track],
      ["white on accent", "#FFFFFF", c.accent],
      ["accent on bg", c.accent, c.bg],
      ["danger on bg", c.danger, c.bg],
    ];
    for (const [name, fg, bg] of pairs) {
      expect(contrastRatio(fg, bg), name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("documents the spec colors that FAIL as text, so they stay decorative", () => {
    // Computed: warn on white 3.59, accent-2 on white 2.33, white on accent-2 2.33.
    expect(contrastRatio(c.warn, c.bg)).toBeLessThan(4.5);
    expect(contrastRatio(c["accent-2"], c.bg)).toBeLessThan(4.5);
    expect(contrastRatio("#FFFFFF", c["accent-2"])).toBeLessThan(4.5);
  });
});
