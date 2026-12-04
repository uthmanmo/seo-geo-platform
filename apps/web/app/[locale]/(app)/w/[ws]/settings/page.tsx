import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { ProfileForm } from "../../../../../../components/profile-form";
import { resolveLocale } from "../../../../../../lib/locale";
import { loadSettings } from "../../../../../../lib/settings-data";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";
import { revokeSessionAction, saveProfileAction } from "./actions";

export default async function SettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ws: string }>;
  searchParams?: Promise<{ saved?: string; error?: string }>;
}): Promise<React.ReactNode> {
  const { locale, ws } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  await getWorkspaceContext(ws);
  const query = (await searchParams) ?? {};
  const t = (key: string): string => translate(lang, key);
  const data = await loadSettings();
  if (data === null)
    return (
      <main id="main">
        <h1>{t("nav.settings")}</h1>
        <p role="alert">{t("settings.profile.error.generic")}</p>
      </main>
    );
  const when = new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeStyle: "short",
    numberingSystem: data.preferences.numberingSystem,
  });
  return (
    <main id="main">
      <h1>{t("nav.settings")}</h1>
      {query.error === "rateLimited" ? (
        <p role="alert">{t("settings.profile.error.rateLimited")}</p>
      ) : null}
      <section aria-labelledby="profile-title">
        <h2 id="profile-title">{t("settings.profile.title")}</h2>
        <ProfileForm
          action={saveProfileAction.bind(null, lang, ws)}
          justSaved={query.saved === "1"}
          initial={{
            displayName: data.preferences.displayName ?? "",
            locale: data.preferences.locale,
            numberingSystem: data.preferences.numberingSystem,
          }}
          labels={{
            name: t("settings.profile.name"),
            language: t("settings.language.interface"),
            languageAr: "العربية",
            languageEn: "English",
            numerals: t("settings.language.numerals"),
            numeralsLatn: t("settings.language.numeralsWestern"),
            numeralsArab: t("settings.language.numeralsArabicIndic"),
            submit: t("settings.profile.save"),
            saved: t("settings.profile.saved"),
            invalid: t("settings.profile.error.invalid"),
            failed: t("settings.profile.error.generic"),
            rateLimited: t("settings.profile.error.rateLimited"),
          }}
        />
      </section>
      <section aria-labelledby="sessions-title">
        <h2 id="sessions-title">{t("settings.sessions.title")}</h2>
        <ul>
          {data.sessions.map((row) => (
            <li key={row.sessionId}>
              <span>{row.userAgent ?? t("settings.sessions.unknownDevice")}</span>{" "}
              <span>
                {t("settings.sessions.lastSeen")}:{" "}
                <time dateTime={row.lastSeenAt.toISOString()}>{when.format(row.lastSeenAt)}</time>
              </span>{" "}
              {row.current ? (
                <strong>{t("settings.sessions.current")}</strong>
              ) : (
                <form action={revokeSessionAction.bind(null, lang, ws)}>
                  <input type="hidden" name="sessionId" value={row.sessionId} />
                  <button type="submit">{t("settings.sessions.revoke")}</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
