"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

// Pages that sit outside the signed-in shell. Everything else already has the shell's own header,
// skip link and language switch, so the page-level ones are not rendered there (no double header).
const PUBLIC = new Set([
  "",
  "login",
  "signup",
  "forgot",
  "reset",
  "verify",
  "invite",
  "free-trial",
  "pricing",
  "free-audit",
  "sample-report",
  "offline",
  "rate-limited",
  "terms",
  "privacy",
  "contact",
  "crawler",
]);

export function usesPublicHeader(pathname: string): boolean {
  const first = pathname.split("/")[2] ?? "";
  return PUBLIC.has(first);
}

/** Renders its children only on pages outside the signed-in shell. */
export function PublicOnly({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return usesPublicHeader(pathname) ? children : null;
}
