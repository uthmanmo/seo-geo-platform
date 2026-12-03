"use client";

import { useParams } from "next/navigation";
import { publicError } from "@seo-geo/core/errors";
import { SystemPage } from "../../components/system-page";

export default function LocaleError({ error }: { error: Error & { digest?: string } }) {
  const params = useParams();
  const locale = params.locale === "en" ? "en" : "ar";
  const shown = publicError(
    error,
    process.env.NODE_ENV === "production",
    error.digest ?? "req_unknown",
  );
  return <SystemPage locale={locale} kind="500" requestId={shown.requestId} />;
}
