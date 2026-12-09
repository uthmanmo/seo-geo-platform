import { randomUUID } from "node:crypto";
import { translate, translateRaw, formatNumber } from "@seo-geo/i18n";
import { AI_CREDIT_PRICES, isAiVisibilityLiveEnabled } from "@seo-geo/providers";
import { hasRole } from "@seo-geo/tenancy";
import { notFound } from "next/navigation";
import { Button } from "../../../../../../components/ui/button";
import { Notice, PageFrame, Section } from "../../../../../../components/ui/card";
import { FIELD_CLASS, Input } from "../../../../../../components/ui/input";
import { listAiChecks, type StoredCheck } from "../../../../../../lib/ai-check-service";
import { resolveLocale } from "../../../../../../lib/locale";
import { readNumbering } from "../../../../../../lib/settings-data";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";
import { submitAiCheckAction } from "./actions";

const ERRORS = [
  "forbidden",
  "invalid",
  "rate_limited",
  "not_live",
  "not_configured",
  "not_in_plan",
  "monthly_check_limit",
  "insufficient_credits",
  "engine_failed",
  "generic",
] as const;

function fill(lang: "ar" | "en", key: string, values: Record<string, string>): string {
  let text = translateRaw(lang, key);
  for (const [name, value] of Object.entries(values)) text = text.replace(`{${name}}`, value);
  return text;
}

function host(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

// ADR-016 slice 5. A manual AI visibility check: a question and a brand or domain. Owners and admins
// run it, every member sees the stored results. While the live switch is off the form is disabled and
// says so; nothing is run or charged. No engine name appears anywhere, only the sources as links.
export default async function AiCheckPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ws: string }>;
  searchParams?: Promise<{ error?: string; notice?: string }>;
}): Promise<React.ReactNode> {
  const { locale, ws } = await params;
  const query = await searchParams;
  const error = ERRORS.find((e) => e === query?.error);
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  const t = (key: string): string => translate(lang, key);
  const workspace = await getWorkspaceContext(ws);
  const digits = await readNumbering();
  const num = (n: number): string => formatNumber(n, lang, digits);
  const live = isAiVisibilityLiveEnabled(process.env);
  const canRun = hasRole(workspace.role, "admin");
  const checks: StoredCheck[] | null = await listAiChecks(
    workspace.userId,
    workspace.workspaceId,
  ).catch(() => null);
  return (
    <PageFrame title={t("aicheck.title")} width="3xl">
      <p className="m-0 text-sm text-prism-muted">{t("aicheck.intro")}</p>
      {error === undefined ? null : <Notice tone="error">{t(`aicheck.error.${error}`)}</Notice>}
      {query?.notice === "done" ? <Notice tone="ok">{t("aicheck.notice.done")}</Notice> : null}
      {live ? null : <Notice tone="error">{t("aicheck.notLive")}</Notice>}
      <Section id="run" title={t("aicheck.title")}>
        {canRun ? (
          <form action={submitAiCheckAction.bind(null, lang, ws)} className="flex flex-col gap-3">
            <input type="hidden" name="key" value={randomUUID()} />
            <label className={FIELD_CLASS}>
              {t("aicheck.form.prompt")}
              <Input name="prompt" required minLength={3} maxLength={500} disabled={!live} />
              <span className="text-sm font-normal text-prism-muted">
                {t("aicheck.form.promptHint")}
              </span>
            </label>
            <label className={FIELD_CLASS}>
              {t("aicheck.form.target")}
              <Input name="target" required minLength={2} maxLength={120} disabled={!live} />
            </label>
            <Button type="submit" disabled={!live} className="self-start">
              {t("aicheck.form.submit")}
            </Button>
            <p className="m-0 text-sm text-prism-muted">
              {fill(lang, "aicheck.form.cost", {
                count: num(AI_CREDIT_PRICES.check.standard),
              })}
            </p>
          </form>
        ) : (
          <p className="m-0 text-sm text-prism-muted">{t("aicheck.error.forbidden")}</p>
        )}
      </Section>
      <Section id="results" title={t("aicheck.results.title")}>
        {checks === null ? (
          <Notice tone="error">{t("aicheck.error.generic")}</Notice>
        ) : checks.length === 0 ? (
          <p className="m-0 text-sm text-prism-muted">{t("aicheck.results.empty")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {checks.map((c) => (
              <li key={c.checkId} className="flex flex-col gap-2 border-b border-prism-border pb-4">
                <p className="m-0 font-medium">{c.prompt}</p>
                <p className="m-0 text-sm text-prism-muted" dir="auto">
                  {c.target}
                </p>
                <p className="m-0 text-sm">
                  {t("aicheck.result.mentions")}:{" "}
                  {fill(lang, "aicheck.result.mentionsValue", {
                    mentioned: num(c.mentioned),
                    returned: num(c.returned),
                  })}
                </p>
                <p className="m-0 text-sm text-prism-muted">
                  {fill(lang, "aicheck.result.charged", { count: num(c.charged) })}
                </p>
                {c.partial ? (
                  <p className="m-0 text-sm text-prism-muted">
                    {fill(lang, "aicheck.result.partial", {
                      returned: num(c.returned),
                      requested: num(c.requested),
                    })}
                  </p>
                ) : null}
                <p className="m-0 text-sm font-medium">{t("aicheck.result.sources")}</p>
                {c.sources.length === 0 ? (
                  <p className="m-0 text-sm text-prism-muted">{t("aicheck.result.noSources")}</p>
                ) : (
                  <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
                    {c.sources.map((s) => (
                      <li key={s.url}>
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          dir="ltr"
                          className="break-all text-prism-fg"
                        >
                          {s.title ?? host(s.url)}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </PageFrame>
  );
}
