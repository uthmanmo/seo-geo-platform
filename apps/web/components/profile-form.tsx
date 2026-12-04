"use client";

import { useActionState } from "react";

export interface ProfileLabels {
  name: string;
  language: string;
  languageAr: string;
  languageEn: string;
  numerals: string;
  numeralsLatn: string;
  numeralsArab: string;
  submit: string;
  saved: string;
  invalid: string;
  failed: string;
  rateLimited: string;
}

interface ProfileState {
  status: "idle" | "saved" | "invalid" | "failed" | "rateLimited";
}
type Pending = Promise<ProfileState>;
type ProfileAction = (previous: ProfileState, form: FormData) => Pending;

export function ProfileForm({
  labels,
  action,
  initial,
  justSaved,
}: {
  labels: ProfileLabels;
  action: ProfileAction;
  initial: { displayName: string; locale: "ar" | "en"; numberingSystem: "latn" | "arab" };
  justSaved: boolean;
}) {
  const [state, run, pending] = useActionState(action, {
    status: justSaved ? "saved" : "idle",
  } satisfies ProfileState);
  return (
    <form action={run}>
      <label>
        {labels.name}
        <input name="displayName" required maxLength={100} defaultValue={initial.displayName} />
      </label>
      <label>
        {labels.language}
        <select name="locale" defaultValue={initial.locale}>
          <option value="ar">{labels.languageAr}</option>
          <option value="en">{labels.languageEn}</option>
        </select>
      </label>
      <label>
        {labels.numerals}
        <select name="numberingSystem" defaultValue={initial.numberingSystem}>
          <option value="latn">{labels.numeralsLatn}</option>
          <option value="arab">{labels.numeralsArab}</option>
        </select>
      </label>
      <button type="submit" disabled={pending}>
        {labels.submit}
      </button>
      {state.status === "saved" ? <p role="status">{labels.saved}</p> : null}
      {state.status === "invalid" ? <p role="alert">{labels.invalid}</p> : null}
      {state.status === "failed" ? <p role="alert">{labels.failed}</p> : null}
      {state.status === "rateLimited" ? <p role="alert">{labels.rateLimited}</p> : null}
    </form>
  );
}
