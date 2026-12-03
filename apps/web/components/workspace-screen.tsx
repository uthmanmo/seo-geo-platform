"use client";

import { useState } from "react";
import { systemCopy, type SystemLocale } from "@seo-geo/i18n/system-copy";
import {
  adminMutationAllowed,
  canArchive,
  showBalance,
  type CreditsPayload,
  type ScreenScenario,
  type WorkspaceRole,
} from "../mocks/workspace";

export function WorkspaceScreen({
  locale,
  title,
  scenario,
  role,
  credits,
  staff = false,
}: {
  locale: SystemLocale;
  title: string;
  scenario: ScreenScenario;
  role: WorkspaceRole;
  credits?: CreditsPayload;
  staff?: boolean;
}) {
  const copy = systemCopy(locale);
  const [archived, setArchived] = useState(false);
  const [reason, setReason] = useState("");
  if (scenario === "loading")
    return (
      <main id="main">
        <p>{title}</p>
      </main>
    );
  if (scenario === "empty")
    return (
      <main id="main">
        <h1>{title}</h1>
        <p>{copy["404"].body}</p>
      </main>
    );
  if (scenario === "error")
    return (
      <main id="main">
        <h1>{title}</h1>
        <p role="alert">{copy["500"].title}</p>
      </main>
    );
  return (
    <main id="main">
      <h1>{title}</h1>
      {credits ? <p data-balance={showBalance(credits)}>{showBalance(credits)}</p> : null}
      {scenario === "partial" ? <p>{copy.offline.banner}</p> : null}
      {canArchive(role) ? (
        <button
          type="button"
          onClick={() => {
            setArchived(true);
          }}
        >
          {archived ? copy.goBack : copy["403"].title}
        </button>
      ) : null}
      {staff ? (
        <form>
          <label>
            {copy["500"].body}
            <input
              name="reason"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
          </label>
          <button type="button" disabled={!adminMutationAllowed(staff, reason)}>
            {copy.goHome}
          </button>
        </form>
      ) : null}
    </main>
  );
}
