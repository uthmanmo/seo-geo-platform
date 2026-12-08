"use client";

import { usePathname, useRouter } from "next/navigation";
import { LocaleMenu } from "../../../packages/ui/patterns/locale-switcher";
import {
  localeChangeBody,
  localeCookie,
  nativeLanguageName,
  switchedHref,
  type AppLocale,
} from "../lib/switch-locale";

const LOCALES = ["ar", "en"] as const;

export function LocaleSwitcher({
  locale,
  label,
  signedIn = false,
  buttonClassName,
}: {
  locale: AppLocale;
  label: string;
  signedIn?: boolean;
  /** Extra classes for the trigger button (the public header styles its own). */
  buttonClassName?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const choices = LOCALES.map((item) => ({
    id: item,
    name: nativeLanguageName(item),
    href: switchedHref(pathname, "", "", item),
  }));
  return (
    <LocaleMenu
      label={label}
      current={nativeLanguageName(locale)}
      choices={choices}
      buttonClassName={buttonClassName}
      onPrefetch={(href) => {
        router.prefetch(href);
      }}
      onSelect={(id) => {
        if (id !== "ar" && id !== "en") return;
        const search = window.location.search;
        const hash = window.location.hash;
        document.cookie = localeCookie(id, window.location.protocol === "https:");
        const body = localeChangeBody(signedIn, id);
        if (body !== null) {
          void fetch("/api/me", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          });
        }
        router.replace(switchedHref(pathname, search, hash, id), { scroll: false });
      }}
    />
  );
}
