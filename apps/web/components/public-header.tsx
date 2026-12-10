"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";

export interface PublicHeaderProps {
  homeHref: string;
  homeLabel: string;
  navLabel: string;
  openLabel: string;
  closeLabel: string;
  links: readonly { key: string; href: string; label: string }[];
  startFree: { href: string; label: string };
  /** Outline button next to Start free. Points at /free-audit until the sample report page ships. */
  liveDemo: { href: string; label: string };
  /** Theme toggle and language switch, rendered by the server layout. */
  controls: ReactNode;
  logo: ReactNode;
}

const LINK =
  "rounded-prism-button px-3 py-2 text-sm no-underline font-medium text-prism-fg transition duration-200 ease-prism hover:bg-prism-track motion-reduce:transition-none";
const OUTLINE =
  "h-9 items-center rounded-prism-button border border-prism-border bg-prism-bg px-4 text-sm font-medium text-prism-fg no-underline transition duration-200 ease-prism hover:bg-prism-track motion-reduce:transition-none";
const SOLID =
  "h-9 items-center rounded-prism-button bg-prism-accent px-4 text-sm font-medium text-prism-on-accent transition duration-200 ease-prism no-underline hover:opacity-90 motion-reduce:transition-none";

/** Sticky public header. Desktop: inline nav. Narrow: a button opens a sheet with the same links. */
export function PublicHeader(props: PublicHeaderProps) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <header className="sticky top-0 z-30 border-b border-prism-border bg-prism-bg text-prism-fg">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <a href={props.homeHref} title={props.homeLabel} className="me-2 text-prism-fg">
          {props.logo}
        </a>
        <nav aria-label={props.navLabel} className="hidden items-center gap-1 md:flex">
          {props.links.map((link) => (
            <a key={link.key} href={link.href} className={LINK}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          {props.controls}
          <a href={props.liveDemo.href} className={`${OUTLINE} hidden md:inline-flex`}>
            {props.liveDemo.label}
          </a>
          <a href={props.startFree.href} className={`${SOLID} hidden md:inline-flex`}>
            {props.startFree.label}
          </a>
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-prism-button border border-prism-border bg-prism-bg text-prism-fg md:hidden"
            aria-expanded={open}
            aria-controls="public-menu"
            aria-label={open ? props.closeLabel : props.openLabel}
            onClick={() => {
              setOpen(!open);
            }}
          >
            {open ? (
              <X aria-hidden="true" size={18} className="shrink-0" />
            ) : (
              <Menu aria-hidden="true" size={18} className="shrink-0" />
            )}
          </button>
        </div>
      </div>
      <div
        id="public-menu"
        hidden={!open}
        className="border-t border-prism-border bg-prism-bg px-4 py-3 md:hidden"
      >
        <nav aria-label={props.navLabel} className="flex flex-col gap-1">
          {props.links.map((link) => (
            <a key={link.key} href={link.href} className={LINK}>
              {link.label}
            </a>
          ))}
          <a href={props.liveDemo.href} className={`${OUTLINE} mt-2 flex justify-center`}>
            {props.liveDemo.label}
          </a>
          <a href={props.startFree.href} className={`${SOLID} flex justify-center`}>
            {props.startFree.label}
          </a>
        </nav>
      </div>
    </header>
  );
}
