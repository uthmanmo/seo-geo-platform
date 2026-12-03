import { AuthScreen } from "../../../../../components/auth-screen";

export default async function VerifyTokenPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  return <AuthScreen locale={locale === "en" ? "en" : "ar"} mode="verify" />;
}
