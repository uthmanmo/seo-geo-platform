import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { AdminFrame } from "../../../../../components/admin-frame";
import { isStaff } from "../../../../../lib/admin-shell";
import { resolveLocale } from "../../../../../lib/locale";

export default async function AdminWorkspacesPage({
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
  return (
    <AdminFrame locale={locale} staff={query.staff}>
      <h1>{translate(resolved.lang, "admin.workspaces.title")}</h1>
    </AdminFrame>
  );
}
