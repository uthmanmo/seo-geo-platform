import { MarketingMotion } from "../../../components/marketing-motion";
import { translate } from "@seo-geo/i18n";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { CopyButton } from "../../../components/ui/copy-button";
import { resolveLocale } from "../../../lib/locale";
import { publicSignupOpen } from "../../../lib/legal";
import { marketingSignupHref } from "../../../lib/marketing";
import { publicMetadata } from "../../../lib/public-metadata";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const resolved = resolveLocale((await params).locale);
  return resolved === null ? {} : publicMetadata(resolved.lang, "mcp");
}

const STEPS = ["step1", "step2", "step3"] as const;
const PROMPTS = ["audit", "geo", "report"] as const;
const ASSISTANTS = ["chatgpt", "claude", "gemini", "perplexity", "copilot", "cursor"] as const;

// Owner decision (docs/STATE.md, 2026-12-08): Rasad MCP is a real planned integration. The page
// says so honestly: "Coming soon", steps describe what is live today versus what ships at launch,
// and no connect button pretends the integration exists yet.
export default async function McpPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  const t = (key: string): string => translate(lang, key);
  const signup = marketingSignupHref(lang, publicSignupOpen());
  return (
    <main
      id="main"
      className="box-border mx-auto flex w-full max-w-5xl flex-col gap-12 px-4 py-12 text-prism-fg"
    >
      <MarketingMotion />
      <header className="flex flex-col items-start gap-4">
        <Badge>{t("mcp.badge")}</Badge>
        <h1 data-reveal="0" className="max-w-3xl text-3xl font-semibold">
          {t("mcp.hero.title")}
        </h1>
        <p className="m-0 max-w-2xl text-prism-muted">{t("mcp.hero.sub")}</p>
        <Button asChild className="no-underline">
          <Link href={signup}>{t("marketing.cta.startFree")}</Link>
        </Button>
        <div
          role="img"
          aria-label={t("mcp.mock.label")}
          className="box-border mt-4 flex w-full max-w-2xl flex-col gap-3 rounded-prism-card border border-prism-border bg-prism-bg p-5 shadow-prism-card"
        >
          <p className="m-0 self-end rounded-prism-button bg-prism-accent px-3 py-2 text-sm text-prism-on-accent">
            {t("mcp.mock.prompt")}
          </p>
          <div className="flex flex-col gap-1 self-start rounded-prism-button border border-prism-border bg-prism-track px-3 py-2 text-sm">
            <p className="m-0">{t("mcp.mock.answer1")}</p>
            <p className="m-0">{t("mcp.mock.answer2")}</p>
            <p className="m-0">{t("mcp.mock.answer3")}</p>
          </div>
          <p className="m-0 text-xs text-prism-muted">{t("mcp.mock.label")}</p>
        </div>
      </header>
      <section aria-labelledby="mcp-what-title" className="flex flex-col gap-3">
        <h2 data-reveal="0" id="mcp-what-title" className="m-0 text-2xl font-semibold">
          {t("mcp.what.title")}
        </h2>
        <p className="m-0 max-w-2xl">{t("mcp.what.p1")}</p>
        <p className="m-0 max-w-2xl">{t("mcp.what.p2")}</p>
        <p className="m-0 max-w-2xl text-prism-muted">{t("mcp.what.p3")}</p>
      </section>
      <section aria-labelledby="mcp-how-title" className="flex flex-col gap-4">
        <h2 data-reveal="0" id="mcp-how-title" className="m-0 text-2xl font-semibold">
          {t("mcp.how.title")}
        </h2>
        <ol className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-3">
          {STEPS.map((step, index) => (
            <li
              key={step}
              className="flex flex-col gap-2 rounded-prism-card border border-prism-border bg-prism-bg p-5 shadow-prism-card sm:p-6"
            >
              <span aria-hidden="true" className="text-2xl font-semibold text-prism-accent">
                {index + 1}
              </span>
              <h3 className="m-0 text-lg font-semibold">{t(`mcp.how.${step}.title`)}</h3>
              <p className="m-0 text-sm text-prism-muted">{t(`mcp.how.${step}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="mcp-prompts-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 data-reveal="0" id="mcp-prompts-title" className="m-0 text-2xl font-semibold">
            {t("mcp.prompts.title")}
          </h2>
          <p className="m-0 text-prism-muted">{t("mcp.prompts.sub")}</p>
        </div>
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-3">
          {PROMPTS.map((prompt) => (
            <li
              key={prompt}
              className="flex flex-col gap-3 rounded-prism-card border border-prism-border bg-prism-bg p-5 shadow-prism-card sm:p-6"
            >
              <h3 className="m-0 text-lg font-semibold">{t(`mcp.prompts.${prompt}.title`)}</h3>
              <p className="m-0 text-sm text-prism-muted">{t(`mcp.prompts.${prompt}.body`)}</p>
              <blockquote className="m-0 rounded-prism-button border border-prism-border bg-prism-track p-3 text-sm">
                {t(`mcp.prompts.${prompt}.prompt`)}
              </blockquote>
              <CopyButton
                text={t(`mcp.prompts.${prompt}.prompt`)}
                label={t("mcp.prompts.try")}
                copiedLabel={t("mcp.prompts.copied")}
              />
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="mcp-assistants-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 data-reveal="0" id="mcp-assistants-title" className="m-0 text-2xl font-semibold">
            {t("mcp.assistants.title")}
          </h2>
          <p className="m-0 text-prism-muted">{t("mcp.assistants.sub")}</p>
        </div>
        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3">
          {ASSISTANTS.map((assistant) => (
            <li
              key={assistant}
              className="rounded-prism-button border border-prism-border bg-prism-bg px-4 py-3 text-center font-medium shadow-prism-card"
            >
              {t(`mcp.assistants.items.${assistant}`)}
            </li>
          ))}
        </ul>
        <p className="m-0 text-xs text-prism-muted">{t("mcp.assistants.note")}</p>
      </section>
      <section
        aria-labelledby="mcp-final-title"
        className="flex flex-col items-start gap-3 rounded-prism-card border border-prism-border bg-prism-bg p-5 shadow-prism-card sm:p-6"
      >
        <h2 data-reveal="0" id="mcp-final-title" className="m-0 text-2xl font-semibold">
          {t("mcp.final.title")}
        </h2>
        <p className="m-0 text-prism-muted">{t("mcp.final.sub")}</p>
        <Button asChild className="no-underline">
          <Link href={signup}>{t("marketing.cta.startFree")}</Link>
        </Button>
      </section>
    </main>
  );
}
