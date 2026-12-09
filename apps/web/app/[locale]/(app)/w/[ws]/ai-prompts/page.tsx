import { translate, translateRaw, formatNumber } from "@seo-geo/i18n";
import { isAiVisibilityLiveEnabled } from "@seo-geo/providers";
import { hasRole } from "@seo-geo/tenancy";
import { notFound } from "next/navigation";
import { Button } from "../../../../../../components/ui/button";
import { Notice, PageFrame, Section } from "../../../../../../components/ui/card";
import { FIELD_CLASS, Input } from "../../../../../../components/ui/input";
import { loadPrompts, type PromptsOverview } from "../../../../../../lib/ai-prompts-service";
import { resolveLocale } from "../../../../../../lib/locale";
import { readNumbering } from "../../../../../../lib/settings-data";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";
import { addPromptAction, setPromptActiveAction } from "./actions";

const ERRORS = [
  "forbidden",
  "invalid",
  "plan_has_no_tracking",
  "prompt_limit",
  "not_found",
  "generic",
] as const;

function fill(lang: "ar" | "en", key: string, values: Record<string, string>): string {
  let text = translateRaw(lang, key);
  for (const [name, value] of Object.entries(values)) text = text.replace(`{${name}}`, value);
  return text;
}

// ADR-016 slice B part 3. The prompts a workspace tracks every week and a short history of each.
// Every member sees them; owners and admins add, pause and resume. No engine name appears anywhere:
// a week reads "mentioned in N of M answers". Nothing runs from this page.
export default async function AiPromptsPage({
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
  const canEdit = hasRole(workspace.role, "admin");
  const data: PromptsOverview | null = await loadPrompts(
    workspace.userId,
    workspace.workspaceId,
  ).catch(() => null);
  const noPlan = data !== null && data.limit === 0;
  return (
    <PageFrame title={t("aiprompts.title")} width="3xl">
      <p className="m-0 text-sm text-prism-muted">{t("aiprompts.intro")}</p>
      {error === undefined ? null : <Notice tone="error">{t(`aiprompts.error.${error}`)}</Notice>}
      {query?.notice === "added" ? <Notice tone="ok">{t("aiprompts.notice.added")}</Notice> : null}
      {query?.notice === "updated" ? (
        <Notice tone="ok">{t("aiprompts.notice.updated")}</Notice>
      ) : null}
      {live ? null : <Notice tone="error">{t("aiprompts.notLive")}</Notice>}
      {noPlan ? <Notice tone="error">{t("aiprompts.noPlan")}</Notice> : null}
      <Section id="add" title={t("aiprompts.form.title")}>
        {data !== null && !noPlan ? (
          <p className="m-0 text-sm text-prism-muted">
            {fill(lang, "aiprompts.usage", { used: num(data.used), limit: num(data.limit) })}
          </p>
        ) : null}
        {canEdit && !noPlan ? (
          <form action={addPromptAction.bind(null, lang, ws)} className="flex flex-col gap-3">
            <label className={FIELD_CLASS}>
              {t("aiprompts.form.prompt")}
              <Input name="prompt" required minLength={3} maxLength={500} />
              <span className="text-sm font-normal text-prism-muted">
                {t("aiprompts.form.promptHint")}
              </span>
            </label>
            <label className={FIELD_CLASS}>
              {t("aiprompts.form.target")}
              <Input name="target" required minLength={2} maxLength={120} />
            </label>
            <Button type="submit" className="self-start">
              {t("aiprompts.form.submit")}
            </Button>
          </form>
        ) : canEdit ? null : (
          <p className="m-0 text-sm text-prism-muted">{t("aiprompts.error.forbidden")}</p>
        )}
      </Section>
      <Section id="list" title={t("aiprompts.list.title")}>
        {data === null ? (
          <Notice tone="error">{t("aiprompts.error.generic")}</Notice>
        ) : data.prompts.length === 0 ? (
          <p className="m-0 text-sm text-prism-muted">{t("aiprompts.list.empty")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {data.prompts.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 border-b border-prism-border pb-4">
                <p className="m-0 font-medium" dir="auto">
                  {p.prompt}
                </p>
                <p className="m-0 text-sm text-prism-muted" dir="auto">
                  {p.target}
                </p>
                {p.active ? null : (
                  <p className="m-0 text-sm text-prism-muted">{t("aiprompts.item.paused")}</p>
                )}
                <p className="m-0 text-sm font-medium">{t("aiprompts.item.history")}</p>
                {p.weeks.length === 0 ? (
                  <p className="m-0 text-sm text-prism-muted">{t("aiprompts.item.noHistory")}</p>
                ) : (
                  <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
                    {p.weeks.map((w) => (
                      <li key={w.week}>
                        {fill(lang, "aiprompts.item.week", {
                          week: num(Number(w.week.slice(-2))),
                          mentioned: num(w.mentioned),
                          returned: num(w.returned),
                        })}
                      </li>
                    ))}
                  </ul>
                )}
                {canEdit && !noPlan ? (
                  <form
                    action={setPromptActiveAction.bind(null, lang, ws, !p.active)}
                    className="self-start"
                  >
                    <input type="hidden" name="promptId" value={p.id} />
                    <Button type="submit" variant="secondary">
                      {t(p.active ? "aiprompts.item.pause" : "aiprompts.item.resume")}
                    </Button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </PageFrame>
  );
}
