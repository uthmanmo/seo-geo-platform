import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CrawlerPage, crawlerMetadata } from "../../../components/crawler-page";
import { resolveLocale } from "../../../lib/locale";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  return resolved === null ? {} : crawlerMetadata(resolved.lang);
}

export default async function CrawlerRoute({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  return <CrawlerPage lang={resolved.lang} />;
}
