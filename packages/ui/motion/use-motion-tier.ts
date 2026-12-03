import { useReducedMotion } from "./use-reduced-motion";

export type MotionTier = "full" | "lite" | "reduced";

export function motionTier(reduced: boolean, cores: number | undefined): MotionTier {
  if (reduced) return "reduced";
  if (cores !== undefined && cores <= 4) return "lite";
  return "full";
}

export function useMotionTier(): MotionTier {
  const reduced = useReducedMotion();
  const cores = typeof navigator === "undefined" ? undefined : navigator.hardwareConcurrency;
  return motionTier(reduced, cores);
}
