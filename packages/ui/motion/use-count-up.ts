import { useEffect, useState } from "react";
import { motionTokens } from "./tokens";
import { useReducedMotion } from "./use-reduced-motion";

/** Count from 0 to `target` using the expressive duration. Reduced motion shows the final value. */
export function useCountUp(target: number): number {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(reduced ? target : 0);
  useEffect(() => {
    if (reduced) {
      setValue(target);
      return;
    }
    const duration = motionTokens.duration.expressive;
    const started = performance.now();
    let frame = 0;
    const tick = (now: number): void => {
      const progress = Math.min(1, (now - started) / duration);
      setValue(Math.round(target * progress));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [reduced, target]);
  return value;
}
