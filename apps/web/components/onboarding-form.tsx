"use client";

import { useActionState } from "react";
import { Button } from "./ui/button";
import { Notice } from "./ui/card";
import { FIELD_CLASS, Input } from "./ui/input";

export interface OnboardingLabels {
  name: string;
  slug: string;
  slugHint: string;
  submit: string;
  errors: {
    invalid: string;
    slugTaken: string;
    unverified: string;
    generic: string;
    rateLimited: string;
  };
}

type Pending = Promise<State>;
type OnboardingAction = (previous: State, form: FormData) => Pending;

interface State {
  error: "invalid" | "slugTaken" | "unverified" | "generic" | "rateLimited" | null;
}

export function OnboardingForm({
  labels,
  action,
}: {
  labels: OnboardingLabels;
  action: OnboardingAction;
}) {
  const [state, run, pending] = useActionState(action, { error: null });
  return (
    <form action={run} className="flex flex-col gap-4">
      <label className={FIELD_CLASS}>
        {labels.name}
        <Input name="name" required maxLength={100} />
      </label>
      <label className={FIELD_CLASS}>
        {labels.slug}
        <Input name="slug" required dir="ltr" autoCapitalize="none" autoCorrect="off" />
        <span className="text-sm font-normal text-prism-muted">{labels.slugHint}</span>
      </label>
      <Button type="submit" disabled={pending} className="self-start">
        {labels.submit}
      </Button>
      {state.error === null ? null : <Notice tone="error">{labels.errors[state.error]}</Notice>}
    </form>
  );
}
