"use client";

import { useState } from "react";
import { normalizeDomainInput } from "../lib/domain-input";

export interface DomainInputLabels {
  label: string;
  placeholder: string;
  submit: string;
  invalid: string;
}

/**
 * Domain field plus button. Accepts "example.com" or a full URL, normalizes it, and goes to
 * `${target}?domain=<host>`. Nothing runs here. Without JavaScript the form still submits the raw
 * text to the same target as a GET, and the target page validates again.
 */
export function DomainInput({
  target,
  labels,
  initial = "",
  id = "domain",
  className,
}: {
  target: string;
  labels: DomainInputLabels;
  initial?: string;
  id?: string;
  className?: string;
}) {
  const [value, setValue] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  const errorId = `${id}-error`;
  return (
    <form
      action={target}
      method="get"
      noValidate
      className={className ?? "flex w-full min-w-0 flex-col gap-2"}
      onSubmit={(event) => {
        const domain = normalizeDomainInput(value);
        if (domain === null) {
          event.preventDefault();
          setInvalid(true);
          return;
        }
        event.preventDefault();
        window.location.assign(`${target}?domain=${encodeURIComponent(domain)}`);
      }}
    >
      <label htmlFor={id} className="text-sm font-medium text-prism-fg">
        {labels.label}
      </label>
      <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row">
        <input
          id={id}
          name="domain"
          type="text"
          inputMode="url"
          autoComplete="url"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
          value={value}
          placeholder={labels.placeholder}
          aria-invalid={invalid}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            if (invalid) setInvalid(false);
          }}
          className="box-border h-11 w-full min-w-0 scroll-mt-24 rounded-prism-input sm:flex-1 border border-prism-border bg-prism-bg px-3 text-start text-prism-fg placeholder:text-prism-muted"
        />
        <button
          type="submit"
          className="box-border h-11 w-full rounded-prism-button bg-prism-accent px-5 sm:w-auto text-sm font-medium text-prism-on-accent transition duration-200 ease-prism hover:opacity-90 motion-reduce:transition-none"
        >
          {labels.submit}
        </button>
      </div>
      <p id={errorId} role="alert" hidden={!invalid} className="m-0 text-sm text-prism-danger">
        {labels.invalid}
      </p>
    </form>
  );
}
