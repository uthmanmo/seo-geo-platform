"use client";

import { useState } from "react";
import { adminMutationAllowed } from "../mocks/workspace";

export function StaffAction({
  reasonLabel,
  actionLabel,
  hint,
}: {
  reasonLabel: string;
  actionLabel: string;
  hint: string;
}) {
  const [reason, setReason] = useState("");
  const allowed = adminMutationAllowed(true, reason);
  return (
    <form>
      <label>
        {reasonLabel}
        <input
          name="reason"
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
          }}
        />
      </label>
      <button type="button" disabled={!allowed}>
        {actionLabel}
      </button>
      {allowed ? null : <p>{hint}</p>}
    </form>
  );
}
