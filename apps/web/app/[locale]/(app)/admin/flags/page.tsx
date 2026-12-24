import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { AdminFrame } from "../../../../../components/admin-frame";
import { loadAdminFlagDefaults } from "../../../../../lib/admin-flag-defaults-server";
import { resolveLocale } from "../../../../../lib/locale";

export const dynamic = "force-dynamic";

export default async function AdminFlagsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const result = await loadAdminFlagDefaults();
  if (result === null) notFound();
  return (
    <AdminFrame locale={locale} staff showFlags>
      <section aria-labelledby="staff-flags-title">
        <h1 id="staff-flags-title">{translate(resolved.lang, "admin.flags.title")}</h1>
        <p>{translate(resolved.lang, "admin.flags.codeDefaultsOnly")}</p>
        <dl>
          {result.flags.map(({ name, defaultEnabled }) => (
            <div key={name}>
              <dt>
                <code dir="ltr">{name}</code>
              </dt>
              <dd>
                {translate(
                  resolved.lang,
                  defaultEnabled ? "admin.flags.defaultOn" : "admin.flags.defaultOff",
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </AdminFrame>
  );
}
