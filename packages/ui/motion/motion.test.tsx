import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { render, screen } from "@testing-library/react";
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { claimCelebration, resetCelebrations } from "./celebration";
import { inlineOffset } from "./inline-offset";
import { RadarSweep } from "./radar-sweep";
import { motionTokens } from "./tokens";
import { useCountUp } from "./use-count-up";
import { motionTier } from "./use-motion-tier";

describe("motion", () => {
  afterEach(() => {
    resetCelebrations();
    vi.restoreAllMocks();
  });

  it("mirrors inline motion and keeps durations on the token scale", () => {
    expect(inlineOffset("sm", "ltr")).toBe(motionTokens.distance.sm);
    expect(inlineOffset("sm", "rtl")).toBe(-motionTokens.distance.sm);
    expect(motionTokens.duration.base).toBe(240);
    expect(motionTokens.easing.enter).toBe("cubic-bezier(0, 0, 0, 1)");
  });

  it("picks a tier from reduced motion and core count", () => {
    expect(motionTier(true, 8)).toBe("reduced");
    expect(motionTier(false, 4)).toBe("lite");
    expect(motionTier(false, 8)).toBe("full");
  });

  it("shows the final count when motion is reduced", () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const { result } = renderHook(() => useCountUp(40));
    expect(result.current).toBe(40);
  });

  it("claims each celebration once", () => {
    expect(claimCelebration("first-audit")).toBe(true);
    expect(claimCelebration("first-audit")).toBe(false);
    expect(claimCelebration("trial-start")).toBe(true);
  });

  it("stops the radar when the document is hidden", () => {
    const cancel = vi.spyOn(globalThis, "cancelAnimationFrame");
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    // reason: jsdom has no canvas context; the sweep only needs these drawing calls.
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      clearRect: () => undefined,
      beginPath: () => undefined,
      arc: () => undefined,
      stroke: () => undefined,
    })) as unknown as HTMLCanvasElement["getContext"];
    render(<RadarSweep label="Radar" />);
    expect(screen.getByRole("img", { name: "Radar" })).toBeInTheDocument();
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cancel).toHaveBeenCalled();
  });

  it("animates only transform and opacity, and strips motion when reduced", () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "motion.css"), "utf8");
    const animated = css.split("@media")[0] ?? "";
    expect(animated).not.toMatch(/\b(width|height|top|left|margin|padding)\s*:/);
    expect(css).toContain("animation: none");
    expect(css).not.toContain('from "motion"');
  });
});
