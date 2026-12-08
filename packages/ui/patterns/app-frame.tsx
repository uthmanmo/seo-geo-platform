"use client";

import { useEffect, useState, type ReactNode } from "react";
import "./frame.css";

const STORAGE_KEY = "rasad.sidebar.collapsed";

export interface FrameItem {
  href: string;
  label: string;
  /** Decorative icon (for example a Lucide glyph); always hidden from screen readers. */
  icon?: ReactNode;
}

export function AppFrame({
  items,
  labels,
  switcher,
  children,
}: {
  items: readonly FrameItem[];
  labels: { skip: string; collapse: string; expand: string };
  switcher?: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [path, setPath] = useState("");
  useEffect(() => {
    setPath(window.location.pathname);
    setCollapsed(window.localStorage.getItem(STORAGE_KEY) === "1");
  }, []);
  const toggle = (): void => {
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      return next;
    });
  };
  return (
    <div className="ui-frame">
      <a className="skip" href="#main">
        {labels.skip}
      </a>
      <Sidebar
        items={items}
        current={path}
        collapsed={collapsed}
        collapseLabel={collapsed ? labels.expand : labels.collapse}
        onToggle={toggle}
      />
      <div>
        <TopBar>{switcher}</TopBar>
        <main id="main" className="ui-main">
          {children}
        </main>
      </div>
      <MobileTabBar items={items} current={path} />
    </div>
  );
}

function isCurrent(path: string, href: string): boolean {
  return path === href || path.startsWith(`${href}/`);
}

export function Sidebar({
  items,
  current = "",
  collapsed,
  collapseLabel,
  onToggle,
}: {
  items: readonly FrameItem[];
  current?: string;
  collapsed: boolean;
  collapseLabel: string;
  onToggle: () => void;
}) {
  return (
    <nav className="ui-sidebar" aria-label="Primary" data-collapsed={collapsed ? "true" : "false"}>
      <button type="button" onClick={onToggle}>
        {collapseLabel}
      </button>
      <ul>
        {items.map((item) => (
          <li key={item.href}>
            <a href={item.href} aria-current={isCurrent(current, item.href) ? "page" : undefined}>
              {item.icon === undefined ? null : (
                <span className="ui-icon" aria-hidden="true">
                  {item.icon}
                </span>
              )}
              <span className="ui-label">{item.label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function TopBar({ children }: { children?: ReactNode }) {
  return <header className="ui-topbar">{children}</header>;
}

export function MobileTabBar({
  items,
  current = "",
}: {
  items: readonly FrameItem[];
  current?: string;
}) {
  return (
    <nav className="ui-tabbar" aria-label="Mobile">
      {items.map((item) => (
        <a
          key={item.href}
          href={item.href}
          aria-current={isCurrent(current, item.href) ? "page" : undefined}
        >
          {item.icon === undefined ? null : (
            <span className="ui-icon" aria-hidden="true">
              {item.icon}
            </span>
          )}
          <span className="ui-label">{item.label}</span>
        </a>
      ))}
    </nav>
  );
}

export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header>
      <h1>{title}</h1>
      {subtitle === undefined ? null : <p>{subtitle}</p>}
    </header>
  );
}
