"use client";

import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { formatIntervalUsd, intervalUsdOptions } from "../lib/pricing";

type NumberDisplay = typeof import("@number-flow/react").default;
const Annual = createContext<{ yearly: boolean; NumberDisplay: NumberDisplay | null }>({
  yearly: false,
  NumberDisplay: null,
});

export function PricingPeriod({
  monthly,
  annual,
  label,
  children,
}: {
  monthly: string;
  annual: string;
  label: string;
  children: ReactNode;
}) {
  const [isAnnual, setAnnual] = useState(false);
  const [NumberDisplay, setNumberDisplay] = useState<NumberDisplay | null>(null);
  const groupId = useId();
  function select(yearly: boolean) {
    setAnnual(yearly);
    if (NumberDisplay === null) {
      void import("@number-flow/react").then(
        ({ default: display }) => {
          setNumberDisplay(() => display);
        },
        () => undefined,
      );
    }
  }
  return (
    <Annual.Provider value={{ yearly: isAnnual, NumberDisplay }}>
      <fieldset className="m-0 flex w-fit flex-wrap gap-1 rounded-prism-card border border-prism-border bg-prism-bg p-1 text-sm text-prism-fg">
        <legend className="sr-only">{label}</legend>
        {[
          { yearly: false, text: monthly },
          { yearly: true, text: annual },
        ].map(({ yearly, text }) => (
          <label key={text} className="cursor-pointer">
            <input
              type="radio"
              name={groupId}
              checked={isAnnual === yearly}
              onChange={() => {
                select(yearly);
              }}
              className="peer sr-only"
            />
            <span className="flex min-h-11 items-center rounded-md px-3 peer-checked:bg-prism-accent peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-prism-accent">
              {text}
            </span>
          </label>
        ))}
      </fieldset>
      {children}
    </Annual.Provider>
  );
}

export function PeriodPrice({
  monthly,
  annual,
  perMonth,
  perYear,
}: {
  monthly: number;
  annual: number;
  perMonth: string;
  perYear: string;
}) {
  const { yearly, NumberDisplay } = useContext(Annual);
  const amount = yearly ? annual : monthly;
  return (
    <p className="m-0" aria-live="polite" aria-atomic="true">
      <span className="relative inline-grid text-3xl font-semibold tabular-nums" dir="ltr">
        <span className={NumberDisplay === null ? "" : "sr-only"}>{formatIntervalUsd(amount)}</span>
        {NumberDisplay !== null ? (
          <span aria-hidden="true">
            <NumberDisplay value={amount} locales="en-US" format={intervalUsdOptions(amount)} />
          </span>
        ) : null}
      </span>{" "}
      <span className="text-sm text-prism-muted">{yearly ? perYear : perMonth}</span>
    </p>
  );
}
