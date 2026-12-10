import { translate } from "@seo-geo/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SampleAudit } from "../../../components/sample-audit";
import { Button } from "../../../components/ui/button";
import { resolveLocale } from "../../../lib/locale";
import { NOINDEX } from "../../../lib/public-metadata";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = resolveLocale((await params).locale);
  return locale === null
    ? NOINDEX
    : { ...NOINDEX, title: translate(locale.lang, "marketing.homeV3.sample.title") };
}

export default async function SampleReportPage({ params }: Props) {
  const locale = resolveLocale((await params).locale);
  if (locale === null) notFound();
  const { lang } = locale;
  const t = (key: string) => translate(lang, `marketing.homeV3.sample.${key}`);
  return (
    <main
      id="main"
      className="box-border mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-12 text-prism-fg"
    >
      <header className="flex flex-col gap-2">
        <span className="w-fit rounded-prism-pill bg-prism-accent-soft px-3 py-1 text-sm font-medium text-prism-fg">
          {t("label")}
        </span>
        <h1 className="m-0 text-3xl font-semibold">{t("title")}</h1>
        <p className="m-0 text-prism-muted">{t("body")}</p>
      </header>
      <div className="rounded-prism-card border border-prism-border bg-prism-bg p-4 sm:p-6">
        <h2 className="sr-only">{t("results")}</h2>
        <SampleAudit lang={lang} />
      </div>
      <Button asChild className="self-start no-underline">
        <a href={`/${lang}#home-domain`}>{t("run")}</a>
      </Button>
    </main>
  );
}
