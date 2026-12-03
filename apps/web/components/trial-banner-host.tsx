"use client";

import { useEffect, useState } from "react";
import { TrialBanner } from "../../../packages/ui/patterns/trial-banner";

const DISMISS_KEY = "rasad.trial.banner.dismissed";

export function TrialBannerHost(props: {
  daysLabel: string;
  remainingLabel: string;
  meterLabel: string;
  seePlans: string;
  seePlansHref: string;
  closeLabel: string;
}) {
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    setDismissed(window.sessionStorage.getItem(DISMISS_KEY) === "1");
  }, []);
  return (
    <TrialBanner
      {...props}
      dismissed={dismissed}
      onDismiss={() => {
        window.sessionStorage.setItem(DISMISS_KEY, "1");
        setDismissed(true);
      }}
    />
  );
}
