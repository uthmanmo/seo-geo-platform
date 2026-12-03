"use client";

import { useParams } from "next/navigation";
import { SystemPage } from "../../components/system-page";

export default function NotFound() {
  const params = useParams();
  const locale = params.locale === "en" ? "en" : "ar";
  return <SystemPage locale={locale} kind="404" />;
}
