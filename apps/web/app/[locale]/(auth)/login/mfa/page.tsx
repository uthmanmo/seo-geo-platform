import { AuthScreen } from "../../../../../components/auth-screen";
import type { AuthScenario } from "../../../../../mocks/auth";

export default async function MfaPage({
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
      mode="mfa"
      {...(query.scenario === undefined ? {} : { scenario: query.scenario })}
    />
  );
}
