"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import {
  nextTheme,
  parseTheme,
  resolveTheme,
  themeCookie,
  THEME_STORAGE_KEY,
  type ThemeChoice,
} from "../lib/theme";

export interface ThemeToggleLabels {
  /** "Theme" */
  label: string;
  system: string;
  light: string;
  dark: string;
}

const THEME_EVENT = "rasad:themechange";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function mediaQuery(): MediaQueryList | null {
  return typeof window.matchMedia === "function" ? window.matchMedia(DARK_QUERY) : null;
}

function apply(choice: ThemeChoice): void {
  const dark = resolveTheme(choice, mediaQuery()?.matches ?? false);
  document.documentElement.setAttribute("data-theme", dark);
}

/**
 * One button that cycles system, light, dark. aria-pressed says whether the page is dark now; the
 * label names the current choice. The same component sits in the public header and the app header.
 */
export function ThemeToggle({
  labels,
  initial,
  className,
}: {
  labels: ThemeToggleLabels;
  initial: ThemeChoice;
  className?: string;
}) {
  const [choice, setChoice] = useState<ThemeChoice>(initial);
  const [dark, setDark] = useState(initial === "dark");

  useEffect(() => {
    const stored = parseTheme(
      /(?:^|; )theme=(light|dark|system)/.exec(document.cookie)?.[1] ??
        window.localStorage.getItem(THEME_STORAGE_KEY),
    );
    setChoice(stored);
    const query = mediaQuery();
    const sync = (): void => {
      setDark(resolveTheme(stored, query?.matches ?? false) === "dark");
      if (stored === "system") apply("system");
    };
    sync();
    query?.addEventListener("change", sync);
    // Another toggle on the same page (header and footer) changed the choice.
    const reread = (): void => {
      const next = parseTheme(/(?:^|; )theme=(light|dark|system)/.exec(document.cookie)?.[1]);
      setChoice(next);
      setDark(resolveTheme(next, mediaQuery()?.matches ?? false) === "dark");
    };
    window.addEventListener(THEME_EVENT, reread);
    return () => {
      query?.removeEventListener("change", sync);
      window.removeEventListener(THEME_EVENT, reread);
    };
  }, []);

  const name = labels[choice];
  const Icon = choice === "system" ? Monitor : choice === "dark" ? Moon : Sun;
  return (
    <button
      type="button"
      className={
        className ??
        "inline-flex h-9 w-9 items-center justify-center rounded-prism-button border border-prism-border bg-prism-bg text-prism-fg transition duration-200 ease-prism hover:bg-prism-track motion-reduce:transition-none"
      }
      aria-label={`${labels.label}: ${name}`}
      aria-pressed={dark}
      title={`${labels.label}: ${name}`}
      onClick={() => {
        const next = nextTheme(choice);
        setChoice(next);
        setDark(resolveTheme(next, mediaQuery()?.matches ?? false) === "dark");
        document.cookie = themeCookie(next, window.location.protocol === "https:");
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
          // Storage can be blocked; the cookie still holds the choice.
        }
        apply(next);
        window.dispatchEvent(new Event(THEME_EVENT));
      }}
    >
      <Icon aria-hidden="true" size={18} className="shrink-0" />
    </button>
  );
}
