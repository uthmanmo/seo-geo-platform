import { tokens } from "../tokens";

/**
 * P0 motion is CSS and canvas. The Motion package is deferred (Othman, 2026-12-03).
 * Durations and easings come from the token file. Do not invent raw millisecond values.
 */
export const motionTokens = tokens.motion;

export const MOTION_PROPERTIES = ["transform", "opacity"] as const;
