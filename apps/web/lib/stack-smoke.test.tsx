// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

// The approved UI stack loads (ESM) and exposes what the build will use. Not a behavior test.
describe("UI stack installs", () => {
  it("motion, recharts, cmdk and lucide-react import", async () => {
    const motion = await import("motion/react");
    expect(motion.motion).toBeDefined();
    const charts = await import("recharts");
    expect(charts.LineChart).toBeDefined();
    const cmdk = await import("cmdk");
    expect(cmdk.Command).toBeDefined();
    const icons = await import("lucide-react");
    expect(icons.Search).toBeDefined();
  });
});
