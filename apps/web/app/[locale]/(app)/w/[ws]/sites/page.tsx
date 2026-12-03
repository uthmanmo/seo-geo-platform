import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { AuditTrail, FilterBar } from "../../../../../../../../packages/ui/patterns/data-tools";
import { SitesTable } from "../../../../../../components/sites-table";
import { WorkspaceScreen } from "../../../../../../components/workspace-screen";
import { readFilter, withFilter, withoutFilter } from "../../../../../../lib/filters";
import { resolveLocale } from "../../../../../../lib/locale";
import type { ScreenScenario, WorkspaceRole } from "../../../../../../mocks/workspace";

const ROWS = [{ id: "site-1", name: "example.com" }] as const;

export default async function SitesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const query = await searchParams;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const scenario = (query.scenario ?? "success") as ScreenScenario;
  const role = (query.role ?? "owner") as WorkspaceRole;
  if (scenario !== "success") {
    return <WorkspaceScreen locale={resolved.lang} title="sites" scenario={scenario} role={role} />;
  }
  const search = query["f[status]"] === undefined ? "" : `?f[status]=${query["f[status]"]}`;
  const active = readFilter(search, "status");
  const chipHref =
    active === "pending"
      ? withoutFilter(search, "status")
      : withFilter(search, "status", "pending");
  return (
    <main id="main">
      <h1>{translate(resolved.lang, "sites.title")}</h1>
      <FilterBar
        searchLabel={translate(resolved.lang, "sites.search")}
        query=""
        chips={[
          {
            id: "status",
            label: translate(resolved.lang, "sites.status.pending"),
            href: chipHref,
          },
        ]}
      />
      <SitesTable
        rows={ROWS.map((row) => ({
          id: row.id,
          name: row.name,
          status: translate(resolved.lang, "sites.status.pending"),
        }))}
        archiveLabel={translate(resolved.lang, "common.archive")}
        canArchive={role !== "viewer"}
      />
      <AuditTrail
        title={translate(resolved.lang, "admin.audit.title")}
        events={[{ id: "site-1", summary: "site.created" }]}
      />
    </main>
  );
}
