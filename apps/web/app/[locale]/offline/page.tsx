"use client";

import { useParams } from "next/navigation";
import { SystemPage } from "../../../components/system-page";

export default function OfflinePage() {
  const params = useParams();
  const locale = params.locale === "en" ? "en" : "ar";
  return <SystemPage locale={locale} kind="offline" />;
}
