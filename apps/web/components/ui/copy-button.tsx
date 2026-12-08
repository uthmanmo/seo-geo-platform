"use client";

import { useState } from "react";
import { Button } from "./button";

/** Copies text to the clipboard and confirms on the button. Nothing is sent anywhere. */
export function CopyButton({
  text,
  label,
  copiedLabel,
}: {
  text: string;
  label: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      aria-live="polite"
      onClick={() => {
        void navigator.clipboard
          .writeText(text)
          .then(() => {
            setCopied(true);
            setTimeout(() => {
              setCopied(false);
            }, 2000);
          })
          .catch(() => undefined);
      }}
    >
      {copied ? copiedLabel : label}
    </Button>
  );
}
