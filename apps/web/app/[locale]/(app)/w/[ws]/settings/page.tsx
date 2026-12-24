import { translate, translateRaw } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { Badge } from "../../../../../../components/ui/badge";
import { Button } from "../../../../../../components/ui/button";
import { Notice, PageFrame, Section } from "../../../../../../components/ui/card";
import { FIELD_CLASS, Input } from "../../../../../../components/ui/input";
import { MfaSection } from "../../../../../../components/mfa-section";
import { RevokeOtherSessions } from "../../../../../../components/revoke-other-sessions";
import { ProfileForm } from "../../../../../../components/profile-form";
import { resolveLocale } from "../../../../../../lib/locale";
import { sessionDeviceLabel } from "../../../../../../lib/session-device-label";
import { loadSettings } from "../../../../../../lib/settings-data";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";
import { revokeOtherSessionsAction, revokeSessionAction, saveProfileAction } from "./actions";

export default async function SettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ws: string }>;
  searchParams?: Promise<{
    saved?: string;
    error?: string;
    exportError?: string;
  }>;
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
      <PageFrame title={t("nav.settings")}>
        <Notice tone="error">{t("settings.profile.error.generic")}</Notice>
      </PageFrame>
    );
  const exportErrors: Record<string, string> = {
    password: t("settings.exportData.errorPassword"),
    rate: t("settings.exportData.errorRateLimited"),
    generic: t("settings.exportData.errorGeneric"),
    auth: t("settings.exportData.errorGeneric"),
  };
  const exportError = exportErrors[query.exportError ?? ""] ?? null;
  const when = new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeStyle: "short",
    numberingSystem: data.preferences.numberingSystem,
  });
  return (
    <PageFrame title={t("nav.settings")}>
      {query.error === "rateLimited" ? (
        <Notice tone="error">{t("settings.profile.error.rateLimited")}</Notice>
      ) : null}
      <Section id="profile" title={t("settings.profile.title")}>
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
      </Section>
      <Section id="security" title={t("settings.mfa.title")}>
        <MfaSection
          labels={{
            title: t("settings.mfa.title"),
            enable: t("settings.mfa.enable"),
            enabled: t("settings.mfa.enabled"),
            disable: t("settings.mfa.disable"),
            scanQr: t("settings.mfa.scanQr"),
            manualKey: t("settings.mfa.manualKey"),
            confirmCode: t("settings.mfa.confirmCode"),
            recovery: t("settings.mfa.recovery"),
            // These catalog entries use literal dotted keys. next-intl walks nested keys;
            // translateRaw reads the flattened catalog without changing the approved text.
            recoveryDownload: translateRaw(lang, "settings.mfa.recovery.download"),
            recoveryRegenerate: translateRaw(lang, "settings.mfa.recovery.regenerate"),
            recoveryRegenerateConfirm: translateRaw(
              lang,
              "settings.mfa.recovery.regenerate.confirm",
            ),
            cancel: t("settings.mfa.cancel"),
            errorInvalid: t("settings.mfa.error.invalid"),
            errorLocked: t("settings.mfa.error.locked"),
            errorGeneric: t("settings.mfa.error.generic"),
          }}
        />
      </Section>
      <Section id="export" title={t("settings.privacy.title")} hint={t("settings.exportData.note")}>
        {exportError === null ? null : <Notice tone="error">{exportError}</Notice>}
        <form method="post" action="/api/account/export" className="flex flex-col gap-4">
          <input type="hidden" name="lang" value={lang} />
          <input type="hidden" name="ws" value={ws} />
          <label className={FIELD_CLASS}>
            {t("settings.exportData.password")}
            <Input type="password" name="password" autoComplete="current-password" required />
          </label>
          <Button type="submit" variant="secondary" className="self-start">
            {t("settings.privacy.export")}
          </Button>
        </form>
      </Section>
      <Section id="sessions" title={t("settings.sessions.title")}>
        {query.error === "sessionRevokeFailed" ? (
          <Notice tone="error">{t("settings.profile.error.generic")}</Notice>
        ) : null}
        <ul className="m-0 flex list-none flex-col divide-y divide-prism-border p-0">
          {data.sessions.map((row) => (
            <li
              key={row.sessionId}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="flex flex-col gap-0.5">
                <bdi className="font-medium">
                  {sessionDeviceLabel(row.userAgent) ?? t("settings.sessions.unknownDevice")}
                </bdi>
                <span className="text-sm text-prism-muted">
                  {t("settings.sessions.lastSeen")}:{" "}
                  <time dateTime={row.lastSeenAt.toISOString()}>{when.format(row.lastSeenAt)}</time>
                </span>
              </div>
              {row.current ? (
                <Badge tone="accent">{t("settings.sessions.current")}</Badge>
              ) : (
                <form action={revokeSessionAction.bind(null, lang, ws)}>
                  <input type="hidden" name="sessionId" value={row.sessionId} />
                  <Button type="submit" variant="secondary" size="sm">
                    {t("settings.sessions.revoke")}
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
        {data.sessions.some((row) => row.current) && data.sessions.some((row) => !row.current) ? (
          <RevokeOtherSessions
            action={revokeOtherSessionsAction.bind(null, lang, ws)}
            label={t("settings.sessions.revokeAll")}
            warning={translateRaw(lang, "settings.sessions.revokeAll.confirm")}
            cancel={t("common.cancel")}
          />
        ) : null}
      </Section>
    </PageFrame>
  );
}
