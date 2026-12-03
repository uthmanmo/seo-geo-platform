import motion from "../tokens/motion.json" with { type: "json" };

/**
 * P0 motion is CSS and canvas. The Motion package is deferred (Othman, 2026-12-03).
 * Durations and easings come from the token file. Do not invent raw millisecond values.
 * This module imports the JSON directly so a client canvas does not load the token file reader.
 */
export const motionTokens = motion;

export const MOTION_PROPERTIES = ["transform", "opacity"] as const;
