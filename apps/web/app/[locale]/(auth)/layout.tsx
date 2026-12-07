import { translate } from "@seo-geo/i18n";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NOINDEX } from "../../../lib/public-metadata";

// Sign-in, sign-up, reset and invite screens are not search landing pages.
// Every page needs a title (WCAG 2.4.2): the product name until each screen has its own.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return { ...NOINDEX, title: translate(locale === "en" ? "en" : "ar", "meta.brand") };
}

export default function AuthLayout({ children }: { children: ReactNode }): ReactNode {
  return children;
}
