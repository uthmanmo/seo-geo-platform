import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NOINDEX } from "../../../lib/public-metadata";

// Sign-in, sign-up, reset and invite screens are not search landing pages.
export const metadata: Metadata = NOINDEX;

export default function AuthLayout({ children }: { children: ReactNode }): ReactNode {
  return children;
}
