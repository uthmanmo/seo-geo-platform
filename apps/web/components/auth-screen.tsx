"use client";

import { useEffect, useState, type ReactNode } from "react";

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}
import { authCopy, type AuthLocale } from "@seo-geo/i18n/auth-copy";
import { signupIssueKey } from "@seo-geo/core/contracts/auth";
import { mockLogin, mockSignup, type AuthScenario } from "../mocks/auth";
import { signupBody } from "@seo-geo/core/contracts/auth";
import { Button } from "./ui/button";
import { FIELD_CLASS, Input } from "./ui/input";
import { postAuth, type AuthReply } from "../lib/auth-client";

const TITLE_CLASS = "text-2xl font-semibold text-prism-fg";

function AuthCard({ children }: { children: ReactNode }) {
  return (
    <main
      id="main"
      className="flex min-h-screen items-center justify-center bg-prism-page px-4 py-10 text-prism-fg"
    >
      <div className="flex w-full max-w-[26rem] flex-col gap-5 rounded-prism-card-lg border border-prism-border bg-prism-bg p-6 shadow-prism-card sm:p-8">
        {children}
      </div>
    </main>
  );
}

export function AuthScreen({
  locale,
  mode,
  scenario,
  token,
  notice,
  paused = false,
}: {
  locale: AuthLocale;
  mode: "signup" | "login" | "forgot" | "mfa" | "verify" | "reset" | "invite";
  /** Dev preview only: ignored in production, where every form calls /api/auth. */
  scenario?: AuthScenario;
  token?: string;
  notice?: string;
  /** Public sign-up is closed (production, legal text not approved yet). Shows the paused text. */
  paused?: boolean;
}) {
  const preview = scenario !== undefined && process.env.NODE_ENV !== "production";
  const [outcome, setOutcome] = useState<"pending" | "ok" | "invalid">("pending");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [recovery, setRecovery] = useState(false);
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
    const mfaError = recovery ? copy.mfa.recovery.error : copy.mfa.error;
    return (
      <AuthCard>
        <h1 className={TITLE_CLASS}>{copy.mfa.title}</h1>
        <p>{recovery ? copy.mfa.recovery.label : copy.mfa.subtitle}</p>
        <form
          className="flex flex-col gap-4"
          action={async (form) => {
            if (preview) {
              setMessage(scenario === "invalid" ? mfaError : null);
              return;
            }
            setBusy(true);
            const r = await postAuth("mfa-verify", { code: field(form, "code") });
            setBusy(false);
            if (r.status === 200) {
              window.location.assign(
                r.next === "verify" ? `/${locale}/verify` : `/${locale}/onboarding`,
              );
            } else if (r.status === 429) setMessage(rateText(r));
            else setMessage(mfaError);
          }}
        >
          <label className={FIELD_CLASS}>
            {recovery ? copy.mfa.recovery.label : copy.mfa.title}
            <Input
              name="code"
              autoComplete="one-time-code"
              inputMode={recovery ? "text" : "numeric"}
              required
            />
          </label>
          <Button type="submit" disabled={busy} className="w-full">
            {copy.mfa.submit}
          </Button>
        </form>
        <button
          type="button"
          className="cursor-pointer border-0 bg-transparent p-0 text-sm text-prism-muted underline hover:text-prism-fg"
          onClick={() => {
            setRecovery(!recovery);
            setMessage(null);
          }}
        >
          {recovery ? copy.mfa.useTotp : copy.mfa.useRecovery}
        </button>
        {message || (preview && scenario === "invalid") ? (
          <p role="alert" className="text-sm text-prism-danger">
            {message ?? mfaError}
          </p>
        ) : null}
      </AuthCard>
    );
  }
  if (mode === "verify") {
    return (
      <AuthCard>
        <h1 className={TITLE_CLASS}>{copy.verify.title}</h1>
        {token === undefined || preview ? (
          <p>{scenario === "existing" ? copy.verify.used : copy.verify.sent}</p>
        ) : outcome === "pending" ? (
          <p role="status" className="text-sm text-prism-muted">
            {copy.signup.submitting}
          </p>
        ) : outcome === "ok" ? (
          <p role="status" className="text-sm text-prism-muted">
            {copy.verify.success}
          </p>
        ) : (
          <p role="alert" className="text-sm text-prism-danger">
            {copy.verify.invalid}
          </p>
        )}
      </AuthCard>
    );
  }
  if (mode === "forgot") {
    return (
      <AuthCard>
        <h1 className={TITLE_CLASS}>{copy.forgot.title}</h1>
        {done ? (
          <p role="status" className="text-sm text-prism-muted">
            {copy.forgot.sent.replace("{email}", email)}
          </p>
        ) : (
          <form
            className="flex flex-col gap-4"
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
            <label className={FIELD_CLASS}>
              {copy.signup.email.label}
              <Input name="email" type="email" autoComplete="email" inputMode="email" required />
            </label>
            <Button type="submit" disabled={busy} className="w-full">
              {copy.forgot.submit}
            </Button>
          </form>
        )}
        {message ? (
          <p role="alert" className="text-sm text-prism-danger">
            {message}
          </p>
        ) : null}
      </AuthCard>
    );
  }
  if (mode === "reset") {
    if (token === undefined || preview) {
      return (
        <AuthCard>
          <h1 className={TITLE_CLASS}>{copy.reset.title}</h1>
          <p>{scenario === "invalid" ? copy.reset.expired : copy.reset.success}</p>
        </AuthCard>
      );
    }
    return (
      <AuthCard>
        <h1 className={TITLE_CLASS}>{copy.reset.title}</h1>
        {done ? (
          <p role="status" className="text-sm text-prism-muted">
            {copy.reset.success}
          </p>
        ) : (
          <form
            className="flex flex-col gap-4"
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
            <label className={FIELD_CLASS}>
              {copy.signup.password.label}
              <Input name="password" type="password" autoComplete="new-password" required />
            </label>
            <Button type="submit" disabled={busy} className="w-full">
              {copy.reset.title}
            </Button>
          </form>
        )}
        {message ? (
          <p role="alert" className="text-sm text-prism-danger">
            {message}
          </p>
        ) : null}
      </AuthCard>
    );
  }
  if (mode === "invite") {
    return (
      <AuthCard>
        <h1 className={TITLE_CLASS}>{copy.login.title}</h1>
        <p>{scenario === "invalid" ? copy.verify.invalid : copy.signup.submit}</p>
      </AuthCard>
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
      window.location.assign(
        r.next === "verify"
          ? `/${locale}/verify`
          : r.next === "mfa"
            ? `/${locale}/login/mfa`
            : `/${locale}/onboarding`,
      );
    } else if (r.status === 429) setMessage(rateText(r));
    else setMessage(copy.login.error.invalid);
  };

  const title = mode === "signup" ? copy.signup.title : copy.login.title;
  if (mode === "signup" && paused) {
    const [beforeLogin, afterLogin] = copy.signup.haveAccount.split("{login}");
    return (
      <AuthCard>
        <h1 className={TITLE_CLASS}>{title}</h1>
        <p role="status" className="text-sm text-prism-muted">
          {copy.signup.paused}
        </p>
        <p className="m-0 text-sm text-prism-muted">
          {beforeLogin}
          <a className="underline" href={`/${locale}/login`}>
            {copy.login.submit}
          </a>
          {afterLogin}
        </p>
      </AuthCard>
    );
  }
  return (
    <AuthCard>
      <h1 className={TITLE_CLASS}>{title}</h1>
      {notice !== undefined ? <p>{notice}</p> : null}
      <form
        className="flex flex-col gap-4"
        action={async (form) => {
          if (mode === "signup") await onSignup(form);
          else await onLogin(form);
        }}
      >
        {mode === "signup" ? (
          <label className={FIELD_CLASS}>
            {copy.signup.name.label}
            <Input name="name" autoComplete="name" />
          </label>
        ) : null}
        <label className={FIELD_CLASS}>
          {mode === "signup" ? copy.signup.email.label : copy.signup.email.label}
          <Input name="email" type="email" autoComplete="email" inputMode="email" />
        </label>
        <label className={FIELD_CLASS}>
          {copy.signup.password.label}
          <Input
            name="password"
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
          />
        </label>
        {mode === "signup" ? (
          <label className="flex items-center gap-2 text-sm text-prism-muted">
            <input name="acceptTerms" type="checkbox" className="size-4 accent-prism-accent" />
            <span>
              {copy.signup.terms.split(/(\{terms\}|\{privacy\})/).map((part, i) =>
                part === "{terms}" ? (
                  <a key={i} href={`/${locale}/terms`} className="underline">
                    {copy.signup.termsLink}
                  </a>
                ) : part === "{privacy}" ? (
                  <a key={i} href={`/${locale}/privacy`} className="underline">
                    {copy.signup.privacyLink}
                  </a>
                ) : (
                  part
                ),
              )}
            </span>
          </label>
        ) : null}
        <Button type="submit" disabled={busy} className="w-full">
          {mode === "signup" ? copy.signup.submit : copy.login.submit}
        </Button>
      </form>
      {issue ? (
        <p role="alert" className="text-sm text-prism-danger">
          {issue}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="text-sm text-prism-muted">
          {message}
        </p>
      ) : null}
    </AuthCard>
  );
}
