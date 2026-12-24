import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { AdminFrame } from "../../../../components/admin-frame";
import { canReadAdminFlagDefaults } from "../../../../lib/admin-flag-defaults-server";
import { getStaffSession } from "../../../../lib/staff";
import { resolveLocale } from "../../../../lib/locale";

export default async function AdminHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const session = await getStaffSession();
  if (session === null) notFound();
  return (
    <AdminFrame locale={locale} staff showFlags={await canReadAdminFlagDefaults(session)}>
      <h1>{translate(resolved.lang, "nav.admin")}</h1>
    </AdminFrame>
  );
}
