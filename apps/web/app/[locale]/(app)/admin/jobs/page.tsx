import { notFound } from "next/navigation";
import { WorkspaceScreen } from "../../../../../components/workspace-screen";

export default async function AdminJobsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ staff?: string }>;
}): Promise<React.ReactNode> {
  const query = await searchParams;
  if (query.staff !== "1") notFound();
  const { locale } = await params;
  return (
    <WorkspaceScreen
      locale={locale === "en" ? "en" : "ar"}
      title="jobs"
      scenario="success"
      role="owner"
      staff
    />
  );
}
