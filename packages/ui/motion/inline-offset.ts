import { motionTokens } from "./tokens";

export type ReadingDirection = "rtl" | "ltr";

/** Logical horizontal offset. Positive distance moves toward the end of the line. */
export function inlineOffset(
  distance: keyof typeof motionTokens.distance,
  dir: ReadingDirection,
): number {
  const value = motionTokens.distance[distance];
  return dir === "rtl" ? -value : value;
}
