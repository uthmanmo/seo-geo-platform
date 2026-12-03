import type { ReactNode } from "react";
import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { AdminNav } from "../../../packages/ui/patterns/admin-nav";
import { ADMIN_SECTIONS, isStaff } from "../lib/admin-shell";
import { resolveLocale } from "../lib/locale";

export function AdminFrame({
  locale,
  staff,
  children,
}: {
  locale: string;
  staff: string | undefined;
  children: ReactNode;
}) {
  if (!isStaff(staff)) notFound();
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  return (
    <div>
      <AdminNav
        label={translate(lang, "nav.admin")}
        items={ADMIN_SECTIONS.map((section) => ({
          href: `/${lang}${section.path}?staff=1`,
          label: translate(lang, section.labelKey),
        }))}
      />
      {children}
    </div>
  );
}
