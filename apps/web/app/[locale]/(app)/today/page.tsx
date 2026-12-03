import { translate } from "@seo-geo/i18n";
import { PageHeader } from "../../../../../../packages/ui/patterns/app-frame";
import { resolveLocale } from "../../../../lib/locale";
import { notFound } from "next/navigation";

export default async function TodayPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  return <PageHeader title={translate(resolved.lang, "nav.today")} />;
}
