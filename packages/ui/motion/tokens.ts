import { tokens } from "../tokens";

/** Durations and easings from the token file. Do not invent raw millisecond values. */
export const motionTokens = tokens.motion;

export const MOTION_PROPERTIES = ["transform", "opacity"] as const;
