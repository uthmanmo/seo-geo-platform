import { retryAfterSeconds } from "@seo-geo/core/errors";
import { SystemPage } from "../../../components/system-page";

export default async function RateLimitedPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ retryAfter?: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const query = await searchParams;
  const seconds = retryAfterSeconds(query.retryAfter ?? null) ?? 0;
  return <SystemPage locale={locale === "en" ? "en" : "ar"} kind="429" seconds={seconds} />;
}
