"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SuggestBanner } from "../../../packages/ui/patterns/suggest-banner";
import {
  fillName,
  nativeLanguageName,
  suggestLocale,
  swapLocale,
  type AppLocale,
} from "../lib/locale-suggest";

const DISMISS_KEY = "rasad.locale.suggest.dismissed";

function readCookie(): string | null {
  const match = /(?:^|; )NEXT_LOCALE=(ar|en)(?:;|$)/.exec(document.cookie);
  return match?.[1] ?? null;
}

export function LocaleSuggest({
  locale,
  titleTemplate,
  switchLabel,
  stayTemplate,
}: {
  locale: AppLocale;
  titleTemplate: string;
  switchLabel: string;
  stayTemplate: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [target, setTarget] = useState<AppLocale | null>(null);
  useEffect(() => {
    if (window.sessionStorage.getItem(DISMISS_KEY) === "1") return;
    setTarget(suggestLocale(readCookie(), locale));
  }, [locale]);
  if (target === null) return null;
  const stay = (): void => {
    window.sessionStorage.setItem(DISMISS_KEY, "1");
    setTarget(null);
  };
  return (
    <SuggestBanner
      title={fillName(titleTemplate, nativeLanguageName(target))}
      switchLabel={switchLabel}
      stayLabel={fillName(stayTemplate, nativeLanguageName(locale))}
      onStay={stay}
      onSwitch={() => {
        const secure = window.location.protocol === "https:" ? "; Secure" : "";
        document.cookie = `NEXT_LOCALE=${target}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
        const next = `${swapLocale(pathname, target)}${window.location.search}${window.location.hash}`;
        router.replace(next, { scroll: false });
      }}
    />
  );
}
