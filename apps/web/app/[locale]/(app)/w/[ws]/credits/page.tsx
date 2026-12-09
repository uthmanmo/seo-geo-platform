import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { UsageView } from "../../../../../../components/usage-view";
import { Notice, PageFrame, Section } from "../../../../../../components/ui/card";
import { getUsage } from "../../../../../../lib/credits-service";
import { resolveLocale } from "../../../../../../lib/locale";
import { readNumbering } from "../../../../../../lib/settings-data";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";

// The balance comes from the real ledger. The fixed cost table is the owner's 2026-12-08 decision
// (docs/STATE.md). No activity list and no cost preview yet: the ledger has no activity read.
export default async function CreditsPage({
  params,
}: {
  params: Promise<{ locale: string; ws: string }>;
}): Promise<React.ReactNode> {
  const { locale, ws } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  const workspace = await getWorkspaceContext(ws);
  const digits = await readNumbering();
  const usage = await getUsage(workspace.workspaceId).catch(() => null);
  return (
    <PageFrame title={translate(lang, "credits.title")} width="2xl">
      {usage === null ? (
        <Section id="balance" title={translate(lang, "credits.balance")}>
          <Notice tone="error">{translate(lang, "credits.usage.error")}</Notice>
        </Section>
      ) : (
        <UsageView
          lang={lang}
          digits={digits}
          summary={usage.summary}
          tracking={usage.tracking}
          checks={usage.checks}
        />
      )}
      <Section id="what-they-buy" title={translate(lang, "credits.whatTheyBuy")}>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm text-prism-muted">
          <li>{translate(lang, "credits.buy.page")}</li>
          <li>{translate(lang, "credits.buy.keyword")}</li>
          <li>{translate(lang, "credits.buy.ai")}</li>
          <li>{translate(lang, "credits.buy.track")}</li>
          <li>{translate(lang, "credits.buy.competitor")}</li>
        </ul>
      </Section>
    </PageFrame>
  );
}
