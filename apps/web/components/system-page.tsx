"use client";

import { useEffect, useState } from "react";
import { fillSystem, systemCopy, type SystemLocale } from "@seo-geo/i18n/system-copy";

export function SystemPage({
  locale,
  kind,
  requestId,
  seconds,
}: {
  locale: SystemLocale;
  kind: "404" | "500" | "429" | "offline";
  requestId?: string;
  seconds?: number;
}) {
  const copy = systemCopy(locale);
  const title = copy[kind].title;
  const body =
    kind === "429"
      ? fillSystem(copy["429"].body, { seconds: String(seconds ?? 0) })
      : kind === "500"
        ? fillSystem(copy["500"].body, { id: requestId ?? "" })
        : copy[kind].body;
  return (
    <main id="main">
      <h1>{title}</h1>
      <p>{body}</p>
      {kind === "429" && seconds !== undefined ? <RetryCountdown seconds={seconds} /> : null}
      {kind === "offline" ? <OfflineNote locale={locale} /> : null}
    </main>
  );
}

export function RetryCountdown({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => {
      setLeft((current) => current - 1);
    }, 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [left]);
  return <p data-countdown={left}>{left}</p>;
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const goOnline = (): void => {
      setOnline(true);
    };
    const goOffline = (): void => {
      setOnline(false);
    };
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);
  return online;
}

function OfflineNote({ locale }: { locale: SystemLocale }) {
  const online = useOnline();
  const copy = systemCopy(locale);
  return <p>{online ? copy.backOnline : copy.offline.banner}</p>;
}
