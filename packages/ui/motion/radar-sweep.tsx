"use client";

import { useEffect, useRef } from "react";
import { motionTokens } from "./tokens";
import { useReducedMotion } from "./use-reduced-motion";

/**
 * Canvas radar. The sweep pauses when the document is hidden or motion is reduced.
 * It does not animate layout properties.
 */
export function RadarSweep({ label }: { label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null || reduced) return;
    const context = canvas.getContext("2d");
    if (context === null) return;
    let frame = 0;
    let running = !document.hidden;
    const started = performance.now();
    const draw = (now: number): void => {
      if (!running) return;
      const period = motionTokens.duration.hero * 4;
      const angle = ((now - started) % period) / period;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.beginPath();
      context.arc(40, 40, 28, 0, angle * Math.PI * 2);
      context.stroke();
      frame = requestAnimationFrame(draw);
    };
    const onVisibility = (): void => {
      running = !document.hidden;
      if (running) frame = requestAnimationFrame(draw);
      else cancelAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", onVisibility);
    if (running) frame = requestAnimationFrame(draw);
    return () => {
      running = false;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reduced]);

  return <canvas ref={canvasRef} width={80} height={80} role="img" aria-label={label} />;
}
