import { notFound } from "next/navigation";
import { AdminFrame } from "../../../../../components/admin-frame";
import { WorkspaceScreen } from "../../../../../components/workspace-screen";
import { isStaff } from "../../../../../lib/admin-shell";
import { resolveLocale } from "../../../../../lib/locale";

export default async function AdminJobsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ staff?: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const query = await searchParams;
  if (resolveLocale(locale) === null || !isStaff(query.staff)) notFound();
  return (
    <AdminFrame locale={locale} staff={query.staff}>
      <WorkspaceScreen
        locale={locale === "en" ? "en" : "ar"}
        title="jobs"
        scenario="success"
        role="owner"
        staff
      />
    </AdminFrame>
  );
}
