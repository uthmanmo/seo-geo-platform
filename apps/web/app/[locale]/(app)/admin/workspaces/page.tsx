import { translate } from "@seo-geo/i18n";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminFrame } from "../../../../../components/admin-frame";
import { canReadAdminFlagDefaults } from "../../../../../lib/admin-flag-defaults-server";
import { getStaffSession } from "../../../../../lib/staff";
import { resolveLocale } from "../../../../../lib/locale";
import { getWorkspaceService } from "../../../../../lib/tenancy-service";

export const dynamic = "force-dynamic";

export default async function AdminWorkspacesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const session = await getStaffSession();
  if (session === null) notFound();
  const t = (key: string) => translate(resolved.lang, key);
  // Staff does not imply membership in every workspace. Preserve the existing tenant boundary.
  const rows = await Promise.resolve()
    .then(() => getWorkspaceService().listWorkspaces(session.userId))
    .catch(() => null);
  return (
    <AdminFrame locale={locale} staff showFlags={await canReadAdminFlagDefaults(session)}>
      <section aria-labelledby="staff-workspaces-title">
        <h1 id="staff-workspaces-title">{t("admin.workspaces.title")}</h1>
        <p>{t("admin.workspaces.scope")}</p>
        {rows === null ? (
          <p role="status">{t("admin.workspaces.unavailable")}</p>
        ) : rows.length === 0 ? (
          <p>{t("admin.workspaces.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table aria-labelledby="staff-workspaces-title">
              <thead>
                <tr>
                  <th scope="col">{t("settings.workspace.name")}</th>
                  <th scope="col">{t("settings.workspace.slug")}</th>
                  <th scope="col">{t("members.role.label")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" dir="auto">
                      {/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug) ? (
                        <Link href={`/${resolved.lang}/w/${row.slug}/today`} prefetch={false}>
                          {row.name}
                        </Link>
                      ) : (
                        row.name
                      )}
                    </th>
                    <td dir="ltr">{row.slug}</td>
                    <td>{t(`roles.${row.role === "member" ? "editor" : row.role}`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminFrame>
  );
}
