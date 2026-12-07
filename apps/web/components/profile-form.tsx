"use client";

import { useActionState } from "react";
import { Button } from "./ui/button";
import { Notice } from "./ui/card";
import { FIELD_CLASS, Input } from "./ui/input";
import { Select } from "./ui/select";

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
    <form action={run} className="flex flex-col gap-4">
      <label className={FIELD_CLASS}>
        {labels.name}
        <Input name="displayName" required maxLength={100} defaultValue={initial.displayName} />
      </label>
      <label className={FIELD_CLASS}>
        {labels.language}
        <Select name="locale" defaultValue={initial.locale}>
          <option value="ar">{labels.languageAr}</option>
          <option value="en">{labels.languageEn}</option>
        </Select>
      </label>
      <label className={FIELD_CLASS}>
        {labels.numerals}
        <Select name="numberingSystem" defaultValue={initial.numberingSystem}>
          <option value="latn">{labels.numeralsLatn}</option>
          <option value="arab">{labels.numeralsArab}</option>
        </Select>
      </label>
      <Button type="submit" disabled={pending} className="self-start">
        {labels.submit}
      </Button>
      {state.status === "saved" ? <Notice tone="ok">{labels.saved}</Notice> : null}
      {state.status === "invalid" ? <Notice tone="error">{labels.invalid}</Notice> : null}
      {state.status === "failed" ? <Notice tone="error">{labels.failed}</Notice> : null}
      {state.status === "rateLimited" ? <Notice tone="error">{labels.rateLimited}</Notice> : null}
    </form>
  );
}
