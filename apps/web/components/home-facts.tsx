"use client";

import { useEffect, useRef, useState } from "react";

type NumberDisplay = typeof import("@number-flow/react").default;

// Final values are server rendered. Animation is decorative, starts once and leaves the
// server text in place on reduced motion, failed import, or older browsers.
export function HomeFacts({ facts }: { facts: readonly { label: string; value: number }[] }) {
  const group = useRef<HTMLDListElement>(null);
  const [Display, setDisplay] = useState<NumberDisplay | null>(null);
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    const element = group.current;
    if (element === null || typeof IntersectionObserver === "undefined") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;
    let active = true;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      void import("@number-flow/react").then(
        ({ default: component }) => {
          if (active && !motion.matches) setDisplay(() => component);
        },
        () => undefined,
      );
    });
    observer.observe(element);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, []);
  useEffect(() => {
    if (Display === null) return;
    let afterPaint = 0;
    const frame = requestAnimationFrame(() => {
      afterPaint = requestAnimationFrame(() => {
        setAnimate(true);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(afterPaint);
    };
  }, [Display]);
  return (
    <dl ref={group} className="m-0 grid grid-cols-1 gap-4 p-0 md:grid-cols-3">
      {facts.map(({ label, value }) => (
        <div
          key={label}
          className="flex min-w-0 flex-col gap-3 rounded-prism-card border border-prism-border bg-prism-bg p-5"
        >
          <dt className="text-sm text-prism-muted">{label}</dt>
          <dd className="m-0 text-2xl font-semibold tabular-nums">
            <span className={Display === null ? "" : "sr-only"}>{value}</span>
            {Display === null ? null : (
              <span aria-hidden="true">
                <Display value={animate ? value : 0} locales="en-US" />
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
