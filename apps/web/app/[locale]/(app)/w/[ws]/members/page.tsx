import { translate } from "@seo-geo/i18n";
import type { Role } from "@seo-geo/tenancy";
import { notFound } from "next/navigation";
import { resolveLocale } from "../../../../../../lib/locale";
import { parseMemberError, toMemberRows } from "../../../../../../lib/members-data";
import { getWorkspaceService } from "../../../../../../lib/tenancy-service";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";
import { Badge } from "../../../../../../components/ui/badge";
import { Button } from "../../../../../../components/ui/button";
import { Notice, PageFrame } from "../../../../../../components/ui/card";
import { Select } from "../../../../../../components/ui/select";
import { changeRoleAction, removeMemberAction } from "./actions";

const ROLE_KEY: Record<Role, string> = {
  viewer: "roles.viewer",
  member: "roles.editor",
  admin: "roles.admin",
  owner: "roles.owner",
};

export default async function MembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ws: string }>;
  searchParams?: Promise<{ error?: string }>;
}): Promise<React.ReactNode> {
  const { locale, ws } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  const workspace = await getWorkspaceContext(ws);
  const t = (key: string): string => translate(lang, key);
  const error = parseMemberError((await searchParams)?.error);
  let rows;
  try {
    const members = await getWorkspaceService().listMembersNamed(
      workspace.userId,
      workspace.workspaceId,
    );
    rows = toMemberRows(members, workspace.userId, workspace.role);
  } catch {
    return (
      <PageFrame title={t("members.title")}>
        <Notice tone="error">{t("members.error.generic")}</Notice>
      </PageFrame>
    );
  }
  const roleChoices: Role[] =
    workspace.role === "owner"
      ? ["viewer", "member", "admin", "owner"]
      : ["viewer", "member", "admin"];
  return (
    <PageFrame title={t("members.title")}>
      {error === null ? null : (
        <Notice tone="error">
          {t(`members.${error === "lastOwner" ? "lastOwner" : `error.${error}`}`)}
        </Notice>
      )}
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {rows.map((row) => (
          <li
            key={row.userId}
            className="flex flex-col gap-3 rounded-prism-card border border-prism-border bg-prism-bg p-5 shadow-prism-card"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-medium">{row.displayName ?? t("members.unnamed")}</span>
                {row.isSelf ? <Badge tone="accent">{t("members.you")}</Badge> : null}
              </div>
              {row.manageable ? null : <Badge>{t(ROLE_KEY[row.role])}</Badge>}
            </div>
            {row.manageable ? (
              <>
                <form
                  action={changeRoleAction.bind(null, lang, ws)}
                  className="flex flex-wrap items-end gap-3"
                >
                  <input type="hidden" name="userId" value={row.userId} />
                  <label className="flex min-w-40 flex-col gap-1.5 text-sm font-medium">
                    {t("members.role.label")}
                    <Select name="role" defaultValue={row.role}>
                      {roleChoices.map((role) => (
                        <option key={role} value={role}>
                          {t(ROLE_KEY[role])}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <Button type="submit" variant="secondary">
                    {t("members.role.update")}
                  </Button>
                </form>
                <details className="text-sm">
                  <summary className="cursor-pointer text-prism-danger">
                    {t("members.remove")}
                  </summary>
                  <form action={removeMemberAction.bind(null, lang, ws)} className="mt-3">
                    <input type="hidden" name="userId" value={row.userId} />
                    <Button type="submit" variant="danger" size="sm">
                      {t("members.removeConfirm")}
                    </Button>
                  </form>
                </details>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </PageFrame>
  );
}
