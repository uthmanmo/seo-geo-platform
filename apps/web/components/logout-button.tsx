"use client";

import { useState } from "react";

/** Ends the session on the server, then goes to the login page whatever the answer was. */
export function LogoutButton({ label, loginHref }: { label: string; loginHref: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void fetch("/api/auth/logout", {
          method: "POST",
          headers: { "content-type": "application/json" },
          credentials: "same-origin",
          body: "{}",
        })
          .catch(() => undefined)
          .finally(() => {
            window.location.assign(loginHref);
          });
      }}
    >
      {label}
    </button>
  );
}
