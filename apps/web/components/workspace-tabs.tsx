"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "../lib/cn";

export interface WorkspaceTab {
  href: string;
  label: string;
}

/** Section links for one workspace. The current section is marked with aria-current. */
export function WorkspaceTabs({ tabs, label }: { tabs: readonly WorkspaceTab[]; label: string }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="mx-auto mb-6 w-full max-w-3xl">
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {tabs.map((tab) => {
          const current = path === tab.href || path.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                {...(current ? { "aria-current": "page" as const } : {})}
                className={cn(
                  "inline-flex h-9 items-center rounded-prism-button px-4 text-sm font-medium no-underline outline-offset-2 transition duration-200 ease-prism focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] motion-reduce:transition-none",
                  current
                    ? "bg-prism-accent-soft text-prism-accent"
                    : "text-prism-muted hover:bg-prism-track hover:text-prism-fg",
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
