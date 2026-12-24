import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { AdminFrame } from "../../../../../components/admin-frame";
import { StaffAction } from "../../../../../components/staff-action";
import { canReadAdminFlagDefaults } from "../../../../../lib/admin-flag-defaults-server";
import { getStaffSession } from "../../../../../lib/staff";
import { resolveLocale } from "../../../../../lib/locale";

export default async function AdminUsersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const session = await getStaffSession();
  if (session === null) notFound();
  const lang = resolved.lang;
  return (
    <AdminFrame locale={locale} staff showFlags={await canReadAdminFlagDefaults(session)}>
      <h1>{translate(lang, "admin.users.title")}</h1>
      <StaffAction
        reasonLabel={translate(lang, "admin.jobs.reason")}
        actionLabel={translate(lang, "admin.users.lock")}
        hint={translate(lang, "admin.reasonRequired")}
      />
    </AdminFrame>
  );
}
