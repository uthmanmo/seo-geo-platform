import { describe, expect, it } from "vitest";
import { sessionDeviceLabel } from "./session-device-label";

const edge =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0";
const iphone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const android =
  "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";

describe("session device label", () => {
  it.each([
    [edge, "Edge · Windows"],
    [iphone, "Safari · iOS"],
    [android, "Chrome · Android"],
    ["Firefox/130.0", "Firefox"],
    ["Mozilla/5.0 (Windows NT 10.0)", "Windows"],
  ])("describes known browser or platform families (%s)", (input, expected) => {
    expect(sessionDeviceLabel(input)).toBe(expected);
  });

  it.each([null, "", "UnrecognizedAgent (arbitrary header text)", edge.repeat(12)])(
    "returns no label for a missing, unrecognized or oversized header (%s)",
    (input) => {
      expect(sessionDeviceLabel(input)).toBeNull();
    },
  );
});
