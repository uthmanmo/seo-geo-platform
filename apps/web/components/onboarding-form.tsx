"use client";

import { useActionState } from "react";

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
    <form action={run}>
      <label>
        {labels.name}
        <input name="name" required maxLength={100} />
      </label>
      <label>
        {labels.slug}
        <input name="slug" required dir="ltr" autoCapitalize="none" autoCorrect="off" />
      </label>
      <p>{labels.slugHint}</p>
      <button type="submit" disabled={pending}>
        {labels.submit}
      </button>
      {state.error === null ? null : <p role="alert">{labels.errors[state.error]}</p>}
    </form>
  );
}
