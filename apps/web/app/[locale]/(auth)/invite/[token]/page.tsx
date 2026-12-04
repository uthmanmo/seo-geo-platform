import { AuthScreen } from "../../../../../components/auth-screen";
import type { AuthScenario } from "../../../../../mocks/auth";

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ scenario?: AuthScenario }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const query = await searchParams;
  return (
    <AuthScreen
      locale={locale === "en" ? "en" : "ar"}
      mode="invite"
      {...(query.scenario === undefined ? {} : { scenario: query.scenario })}
    />
  );
}
