"use client";

import { useState } from "react";

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}
import { authCopy, type AuthLocale } from "@seo-geo/i18n/auth-copy";
import { signupIssueKey } from "@seo-geo/core/contracts/auth";
import { mockLogin, mockSignup, type AuthScenario } from "../mocks/auth";
import { signupBody } from "@seo-geo/core/contracts/auth";

export function AuthScreen({
  locale,
  mode,
  scenario = "ok",
  notice,
}: {
  locale: AuthLocale;
  mode: "signup" | "login" | "forgot" | "mfa" | "verify" | "reset" | "invite";
  scenario?: AuthScenario;
  notice?: string;
}) {
  const copy = authCopy(locale);
  const [message, setMessage] = useState<string | null>(null);
  const [issue, setIssue] = useState<string | null>(null);

  if (mode === "mfa") {
    return (
      <main id="main">
        <h1>{copy.mfa.title}</h1>
        <p>{copy.mfa.subtitle}</p>
        {scenario === "invalid" ? <p role="alert">{copy.mfa.error}</p> : null}
      </main>
    );
  }
  if (mode === "verify") {
    return (
      <main id="main">
        <h1>{copy.verify.title}</h1>
        <p>{scenario === "existing" ? copy.verify.used : copy.verify.success}</p>
      </main>
    );
  }
  if (mode === "forgot") {
    return (
      <main id="main">
        <h1>{copy.forgot.title}</h1>
        <p>{copy.forgot.sent.replace("{email}", "samira@example.com")}</p>
      </main>
    );
  }
  if (mode === "reset") {
    return (
      <main id="main">
        <h1>{copy.reset.title}</h1>
        <p>{scenario === "invalid" ? copy.reset.expired : copy.reset.success}</p>
      </main>
    );
  }
  if (mode === "invite") {
    return (
      <main id="main">
        <h1>{copy.login.title}</h1>
        <p>{scenario === "invalid" ? copy.verify.invalid : copy.signup.submit}</p>
      </main>
    );
  }

  const onSignup = (form: FormData): void => {
    const parsed = signupBody.safeParse({
      name: field(form, "name"),
      email: field(form, "email"),
      password: field(form, "password"),
      acceptTerms: form.get("acceptTerms") === "on" ? true : false,
      locale,
    });
    if (!parsed.success) {
      setIssue(signupIssueKey(parsed.error));
      setMessage(null);
      return;
    }
    const result = mockSignup(parsed.data, scenario);
    setIssue(null);
    setMessage(result.code ?? null);
  };

  const onLogin = (form: FormData): void => {
    const result = mockLogin(
      { email: field(form, "email"), password: field(form, "password") },
      scenario,
    );
    setIssue(null);
    if (result.code === "auth.invalid") setMessage(copy.login.error.invalid);
    else if (result.code === "auth.locked") setMessage(copy.login.error.locked);
    else setMessage(result.next ?? result.code ?? null);
  };

  const title = mode === "signup" ? copy.signup.title : copy.login.title;
  return (
    <main id="main">
      <h1>{title}</h1>
      {notice !== undefined ? <p>{notice}</p> : null}
      <form
        action={(form) => {
          if (mode === "signup") onSignup(form);
          else onLogin(form);
        }}
      >
        {mode === "signup" ? (
          <label>
            {copy.signup.name.label}
            <input name="name" autoComplete="name" />
          </label>
        ) : null}
        <label>
          {mode === "signup" ? copy.signup.email.label : copy.signup.email.label}
          <input name="email" type="email" autoComplete="email" inputMode="email" />
        </label>
        <label>
          {copy.signup.password.label}
          <input
            name="password"
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
          />
        </label>
        {mode === "signup" ? (
          <label>
            <input name="acceptTerms" type="checkbox" />
            {copy.signup.terms}
          </label>
        ) : null}
        <button type="submit">{mode === "signup" ? copy.signup.submit : copy.login.submit}</button>
      </form>
      {issue ? <p role="alert">{issue}</p> : null}
      {message ? <p role="status">{message}</p> : null}
    </main>
  );
}
