import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { AdminFrame } from "../../../../../components/admin-frame";
import { JobsTable } from "../../../../../components/jobs-table";
import { canReadAdminFlagDefaults } from "../../../../../lib/admin-flag-defaults-server";
import { getStaffSession } from "../../../../../lib/staff";
import { loadJobOverview } from "../../../../../lib/job-overview";
import { resolveLocale } from "../../../../../lib/locale";

export const dynamic = "force-dynamic";

export default async function AdminJobsPage({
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
  const overview = await loadJobOverview(session.userId);
  return (
    <AdminFrame locale={locale} staff showFlags={await canReadAdminFlagDefaults(session)}>
      <div>
        <h1>{translate(lang, "admin.jobs.title")}</h1>
        {overview.kind === "unavailable" ? (
          <p role="status">{translate(lang, "admin.jobs.unavailable")}</p>
        ) : (
          <JobsTable
            rows={overview.rows}
            labels={{
              queue: translate(lang, "admin.jobs.queue"),
              queued: translate(lang, "admin.jobs.status.queued"),
              running: translate(lang, "admin.jobs.status.running"),
              succeeded: translate(lang, "admin.jobs.status.succeeded"),
              failed: translate(lang, "admin.jobs.status.failed"),
              dead: translate(lang, "admin.jobs.status.dead"),
              empty: translate(lang, "admin.jobs.empty"),
            }}
          />
        )}
      </div>
    </AdminFrame>
  );
}
