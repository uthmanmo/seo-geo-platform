import type { ReactNode } from "react";
import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { AdminNav } from "../../../packages/ui/patterns/admin-nav";
import { ADMIN_SECTIONS } from "../lib/admin-shell";
import { resolveLocale } from "../lib/locale";

export function AdminFrame({
  locale,
  staff,
  children,
}: {
  locale: string;
  /** Already decided by the real check on the server (lib/staff.ts). */
  staff: boolean;
  children: ReactNode;
}) {
  if (!staff) notFound();
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  return (
    <div>
      <AdminNav
        label={translate(lang, "nav.admin")}
        items={ADMIN_SECTIONS.map((section) => ({
          href: `/${lang}${section.path}`,
          label: translate(lang, section.labelKey),
        }))}
      />
      {children}
    </div>
  );
}
