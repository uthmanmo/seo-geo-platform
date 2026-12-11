"use client";

import { useEffect } from "react";

const SELECTOR = "[data-reveal]";

/** Progressive enhancement: the initial, server and reduced-motion states are always readable. */
export function MarketingMotion({ depth = false }: { depth?: boolean } = {}) {
  useEffect(() => {
    if (
      typeof IntersectionObserver === "undefined" ||
      typeof Element.prototype.animate !== "function"
    )
      return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const root = document.documentElement;
    const distance = depth ? (window.innerWidth < 640 ? 44 : 68) : 12;
    const inFlight = new Map<HTMLElement, Animation>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || !(entry.target instanceof HTMLElement)) continue;
          const el = entry.target;
          observer.unobserve(el);
          if (
            reduce.matches ||
            el.dataset.motionPlayed === "true" ||
            el.contains(document.activeElement)
          )
            continue;
          el.dataset.motionPlayed = "true";
          const stagger = Number(el.dataset.reveal ?? 0);
          const delay = Number.isFinite(stagger)
            ? Math.min(4, Math.max(0, stagger)) * (depth ? 82 : 55)
            : 0;
          // Do not move link or form hitboxes as scroll brings them into view.
          // Hover lift is a separate pointer-only effect on the home tool cards.
          const hasControls =
            el.matches("a, button, input, select, textarea, summary") ||
            el.querySelector("a, button, input, select, textarea, summary") !== null;
          const animation = el.animate(
            hasControls
              ? [{ opacity: 0.8 }, { opacity: 1 }]
              : [
                  { opacity: depth ? 0.48 : 0.72, translate: `0 ${String(distance)}px` },
                  { opacity: 1, translate: "0 0" },
                ],
            {
              delay,
              duration: depth ? 730 : 420,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              fill: "backwards",
            },
          );
          inFlight.set(el, animation);
          animation.onfinish = () => {
            inFlight.delete(el);
          };
        }
      },
      { rootMargin: "0px 0px -24px 0px", threshold: 0.05 },
    );
    function syncPreference() {
      if (reduce.matches) {
        observer.disconnect();
        for (const animation of inFlight.values()) animation.cancel();
        inFlight.clear();
        delete root.dataset.marketingMotion;
        return;
      }
      document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
        if (el.dataset.motionPlayed !== "true") observer.observe(el);
      });
      root.dataset.marketingMotion = "ready";
    }
    function cancelOnFocus(event: FocusEvent) {
      if (!(event.target instanceof HTMLElement)) return;
      for (const [el, animation] of inFlight) {
        if (!el.contains(event.target)) continue;
        animation.cancel();
        inFlight.delete(el);
      }
    }
    syncPreference();
    reduce.addEventListener("change", syncPreference);
    document.addEventListener("focusin", cancelOnFocus);
    return () => {
      observer.disconnect();
      for (const animation of inFlight.values()) animation.cancel();
      reduce.removeEventListener("change", syncPreference);
      document.removeEventListener("focusin", cancelOnFocus);
      delete root.dataset.marketingMotion;
    };
  }, [depth]);
  return null;
}
