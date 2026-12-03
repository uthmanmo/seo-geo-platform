import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { AdminFrame } from "../../../../../components/admin-frame";
import { StaffAction } from "../../../../../components/staff-action";
import { isStaff } from "../../../../../lib/admin-shell";
import { resolveLocale } from "../../../../../lib/locale";

export default async function AdminUsersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ staff?: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const query = await searchParams;
  const resolved = resolveLocale(locale);
  if (resolved === null || !isStaff(query.staff)) notFound();
  const lang = resolved.lang;
  return (
    <AdminFrame locale={locale} staff={query.staff}>
      <h1>{translate(lang, "admin.users.title")}</h1>
      <StaffAction
        reasonLabel={translate(lang, "admin.jobs.reason")}
        actionLabel={translate(lang, "admin.users.lock")}
        hint={translate(lang, "admin.reasonRequired")}
      />
    </AdminFrame>
  );
}
