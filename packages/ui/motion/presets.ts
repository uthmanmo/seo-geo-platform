import { motionTokens } from "./tokens";

/** CSS variable presets. Only transform and opacity are animated. */
export function enterStyle(dir: "rtl" | "ltr"): Record<string, string> {
  const shift = dir === "rtl" ? motionTokens.distance.sm : -motionTokens.distance.sm;
  return {
    transform: `translateX(${String(shift)}px)`,
    opacity: "0",
    transitionProperty: "transform, opacity",
    transitionDuration: `${String(motionTokens.duration.base)}ms`,
    transitionTimingFunction: motionTokens.easing.enter,
  };
}

export function reducedStyle(): Record<string, string> {
  return {
    transform: "none",
    opacity: "1",
    transition: "none",
    animation: "none",
  };
}
