import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { translate } from "@seo-geo/i18n";
import { DomainInput } from "../../../components/domain-input";
import { marketingSignupHref } from "../../../lib/marketing";
import { publicSignupOpen } from "../../../lib/legal";
import { resolveLocale } from "../../../lib/locale";
import { normalizeDomainInput } from "../../../lib/domain-input";
import { NOINDEX, publicMetadata } from "../../../lib/public-metadata";

type Search = Promise<{ domain?: string | string[] }>;

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Search;
}): Promise<Metadata> {
  const resolved = resolveLocale((await params).locale);
  if (resolved === null) return {};
  const base = publicMetadata(resolved.lang, "freeAudit");
  // A page with a domain in the address is a result for one site: never indexed.
  const domain = firstValue((await searchParams).domain);
  return domain === "" ? base : { ...base, ...NOINDEX };
}

/**
 * Free audit entry. While the public audit engine is not open (US-1.5 is built but switched off),
 * the form hands the visitor to the next step with the domain kept in the address. No audit runs.
 */
export default async function FreeAuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Search;
}): Promise<React.ReactNode> {
  const resolved = resolveLocale((await params).locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  const prefilled = normalizeDomainInput(firstValue((await searchParams).domain)) ?? "";
  const t = (key: string): string => translate(lang, key);
  return (
    <main
      id="main"
      className="mx-auto box-border flex w-full max-w-2xl flex-col gap-6 px-4 py-16 text-prism-fg"
    >
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-3xl font-semibold">{t("marketing.freeAudit.title")}</h1>
        <p className="m-0 text-prism-muted">{t("marketing.freeAudit.subtitle")}</p>
      </header>
      <DomainInput
        target={marketingSignupHref(lang, publicSignupOpen())}
        initial={prefilled}
        labels={{
          label: t("marketing.freeAudit.label"),
          placeholder: t("marketing.freeAudit.placeholder"),
          submit: t("marketing.freeAudit.submit"),
          invalid: t("marketing.freeAudit.invalid"),
        }}
      />
      <p className="m-0 text-sm text-prism-muted">{t("marketing.freeAudit.note")}</p>
    </main>
  );
}
