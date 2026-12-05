import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { AdminFrame } from "../../../../../components/admin-frame";
import { currentUserIsStaff } from "../../../../../lib/staff";
import { resolveLocale } from "../../../../../lib/locale";

export default async function AdminWorkspacesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null || !(await currentUserIsStaff())) notFound();
  return (
    <AdminFrame locale={locale} staff>
      <h1>{translate(resolved.lang, "admin.workspaces.title")}</h1>
    </AdminFrame>
  );
}
