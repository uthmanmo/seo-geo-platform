import { translate } from "@seo-geo/i18n";
import type { Role } from "@seo-geo/tenancy";
import { notFound } from "next/navigation";
import { resolveLocale } from "../../../../../../lib/locale";
import { parseMemberError, toMemberRows } from "../../../../../../lib/members-data";
import { getWorkspaceService } from "../../../../../../lib/tenancy-service";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";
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
      <main id="main">
        <h1>{t("members.title")}</h1>
        <p role="alert">{t("members.error.generic")}</p>
      </main>
    );
  }
  const roleChoices: Role[] =
    workspace.role === "owner"
      ? ["viewer", "member", "admin", "owner"]
      : ["viewer", "member", "admin"];
  return (
    <main id="main">
      <h1>{t("members.title")}</h1>
      {error === null ? null : (
        <p role="alert">{t(`members.${error === "lastOwner" ? "lastOwner" : `error.${error}`}`)}</p>
      )}
      <ul>
        {rows.map((row) => (
          <li key={row.userId}>
            <span>{row.displayName ?? t("members.unnamed")}</span>{" "}
            {row.isSelf ? <strong>{t("members.you")}</strong> : null}{" "}
            {row.manageable ? (
              <>
                <form action={changeRoleAction.bind(null, lang, ws)}>
                  <input type="hidden" name="userId" value={row.userId} />
                  <label>
                    {t("members.role.label")}
                    <select name="role" defaultValue={row.role}>
                      {roleChoices.map((role) => (
                        <option key={role} value={role}>
                          {t(ROLE_KEY[role])}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="submit">{t("members.role.update")}</button>
                </form>
                <details>
                  <summary>{t("members.remove")}</summary>
                  <form action={removeMemberAction.bind(null, lang, ws)}>
                    <input type="hidden" name="userId" value={row.userId} />
                    <button type="submit">{t("members.removeConfirm")}</button>
                  </form>
                </details>
              </>
            ) : (
              <span>{t(ROLE_KEY[row.role])}</span>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
