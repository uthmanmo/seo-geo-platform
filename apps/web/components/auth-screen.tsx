"use client";

import { useEffect, useState } from "react";

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}
import { authCopy, type AuthLocale } from "@seo-geo/i18n/auth-copy";
import { signupIssueKey } from "@seo-geo/core/contracts/auth";
import { mockLogin, mockSignup, type AuthScenario } from "../mocks/auth";
import { signupBody } from "@seo-geo/core/contracts/auth";
import { postAuth, type AuthReply } from "../lib/auth-client";

export function AuthScreen({
  locale,
  mode,
  scenario,
  token,
  notice,
}: {
  locale: AuthLocale;
  mode: "signup" | "login" | "forgot" | "mfa" | "verify" | "reset" | "invite";
  /** Dev preview only: ignored in production, where every form calls /api/auth. */
  scenario?: AuthScenario;
  token?: string;
  notice?: string;
}) {
  const preview = scenario !== undefined && process.env.NODE_ENV !== "production";
  const [outcome, setOutcome] = useState<"pending" | "ok" | "invalid">("pending");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [email, setEmail] = useState("");
  const copy = authCopy(locale);
  const [message, setMessage] = useState<string | null>(null);
  const [issue, setIssue] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "verify" || token === undefined || preview) return;
    let live = true;
    void postAuth("verify-email", { token }).then((r) => {
      if (live) setOutcome(r.status === 200 ? "ok" : "invalid");
    });
    return () => {
      live = false;
    };
  }, [mode, token, preview]);

  const rateText = (r: AuthReply): string =>
    copy.login.rateLimited.replace("{seconds}", String(r.retryAfterSec ?? 30));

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
        {token === undefined || preview ? (
          <p>{scenario === "existing" ? copy.verify.used : copy.verify.success}</p>
        ) : outcome === "pending" ? (
          <p role="status">{copy.signup.submitting}</p>
        ) : outcome === "ok" ? (
          <p role="status">{copy.verify.success}</p>
        ) : (
          <p role="alert">{copy.verify.invalid}</p>
        )}
      </main>
    );
  }
  if (mode === "forgot") {
    return (
      <main id="main">
        <h1>{copy.forgot.title}</h1>
        {done ? (
          <p role="status">{copy.forgot.sent.replace("{email}", email)}</p>
        ) : (
          <form
            action={async (form) => {
              const value = field(form, "email");
              setBusy(true);
              const r = await postAuth("request-password-reset", { email: value });
              setBusy(false);
              if (r.status === 202) {
                setEmail(value);
                setMessage(null);
                setDone(true);
              } else setMessage(r.status === 429 ? rateText(r) : copy.login.error.invalid);
            }}
          >
            <label>
              {copy.signup.email.label}
              <input name="email" type="email" autoComplete="email" inputMode="email" required />
            </label>
            <button type="submit" disabled={busy}>
              {copy.forgot.submit}
            </button>
          </form>
        )}
        {message ? <p role="alert">{message}</p> : null}
      </main>
    );
  }
  if (mode === "reset") {
    if (token === undefined || preview) {
      return (
        <main id="main">
          <h1>{copy.reset.title}</h1>
          <p>{scenario === "invalid" ? copy.reset.expired : copy.reset.success}</p>
        </main>
      );
    }
    return (
      <main id="main">
        <h1>{copy.reset.title}</h1>
        {done ? (
          <p role="status">{copy.reset.success}</p>
        ) : (
          <form
            action={async (form) => {
              setBusy(true);
              const r = await postAuth("reset-password", {
                token,
                password: field(form, "password"),
              });
              setBusy(false);
              if (r.status === 200) {
                setMessage(null);
                setDone(true);
              } else if (r.code === "validation") setMessage(copy.signup.password.hint);
              else if (r.status === 429) setMessage(rateText(r));
              else setMessage(copy.reset.expired);
            }}
          >
            <label>
              {copy.signup.password.label}
              <input name="password" type="password" autoComplete="new-password" required />
            </label>
            <button type="submit" disabled={busy}>
              {copy.reset.title}
            </button>
          </form>
        )}
        {message ? <p role="alert">{message}</p> : null}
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

  const onSignup = async (form: FormData): Promise<void> => {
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
    setIssue(null);
    if (preview) {
      setMessage(mockSignup(parsed.data, scenario).code ?? null);
      return;
    }
    setBusy(true);
    const r = await postAuth("signup", parsed.data);
    setBusy(false);
    if (r.status === 202) {
      window.location.assign(`/${locale}/verify`);
    } else if (r.status === 429) setMessage(rateText(r));
    else if (r.code === "validation") setIssue("errors.validation.required");
    else setMessage(copy.login.error.invalid);
  };

  const onLogin = async (form: FormData): Promise<void> => {
    const input = { email: field(form, "email"), password: field(form, "password") };
    setIssue(null);
    if (preview) {
      const result = mockLogin(input, scenario);
      if (result.code === "auth.invalid") setMessage(copy.login.error.invalid);
      else if (result.code === "auth.locked") setMessage(copy.login.error.locked);
      else setMessage(result.next ?? result.code ?? null);
      return;
    }
    setBusy(true);
    const r = await postAuth("login", input);
    setBusy(false);
    if (r.status === 200) {
      window.location.assign(r.next === "verify" ? `/${locale}/verify` : `/${locale}/onboarding`);
    } else if (r.status === 429) setMessage(rateText(r));
    else setMessage(copy.login.error.invalid);
  };

  const title = mode === "signup" ? copy.signup.title : copy.login.title;
  return (
    <main id="main">
      <h1>{title}</h1>
      {notice !== undefined ? <p>{notice}</p> : null}
      <form
        action={async (form) => {
          if (mode === "signup") await onSignup(form);
          else await onLogin(form);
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
        <button type="submit" disabled={busy}>
          {mode === "signup" ? copy.signup.submit : copy.login.submit}
        </button>
      </form>
      {issue ? <p role="alert">{issue}</p> : null}
      {message ? <p role="status">{message}</p> : null}
    </main>
  );
}
