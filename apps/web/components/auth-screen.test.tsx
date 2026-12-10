import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthScreen } from "./auth-screen";

interface Call {
  url: string;
  body: unknown;
}

function stubFetch(status: number, body: unknown): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    calls.push({ url, body: JSON.parse(typeof init?.body === "string" ? init.body : "null") });
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  });
  return calls;
}

function fill(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function submit(name: string): void {
  const form = screen.getByRole("button", { name }).closest("form");
  if (form === null) throw new Error("no form");
  fireEvent.submit(form);
}

describe("AuthScreen wired to /api/auth", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("login shows the neutral error on 401", async () => {
    const calls = stubFetch(401, { code: "auth.invalid" });
    render(<AuthScreen locale="en" mode="login" />);
    fill("Work email", "a@example.com");
    fill("Password", "wrong-password");
    submit("Log in");
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe("Email or password is incorrect.");
    });
    expect(calls[0]?.url).toBe("/api/auth/login");
  });

  it("login shows the rate-limit seconds from the server", async () => {
    stubFetch(429, { code: "auth.rate_limited", retryAfterSec: 42 });
    render(<AuthScreen locale="en" mode="login" />);
    fill("Work email", "a@example.com");
    fill("Password", "x");
    submit("Log in");
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("42");
    });
  });

  it("verify page without a token says the link was sent, not that the email is verified", () => {
    render(<AuthScreen locale="en" mode="verify" />);
    expect(screen.getByText("We sent you a verification link. Open it to continue.")).toBeTruthy();
    expect(screen.queryByText("Email verified. Let's set up your workspace.")).toBeNull();
  });

  it("verify page confirms a good token and rejects a bad one", async () => {
    const calls = stubFetch(200, { ok: true });
    const view = render(<AuthScreen locale="en" mode="verify" token="t1" />);
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        "Email verified. Let's set up your workspace.",
      );
    });
    expect(calls[0]).toEqual({ url: "/api/auth/verify-email", body: { token: "t1" } });
    view.unmount();
    stubFetch(400, { code: "auth.invalid_token" });
    render(<AuthScreen locale="en" mode="verify" token="bad" />);
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "This link isn't valid. Request a new one.",
      );
    });
  });

  it("forgot password shows the same message for any address", async () => {
    stubFetch(202, { code: "reset_sent" });
    render(<AuthScreen locale="en" mode="forgot" />);
    fill("Work email", "nobody@example.com");
    submit("Send reset link");
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        "If an account exists for nobody@example.com, a reset link is on its way.",
      );
    });
  });

  it("reset sends token and password, and reports an expired link", async () => {
    const calls = stubFetch(400, { code: "auth.invalid_token" });
    render(<AuthScreen locale="en" mode="reset" token="r1" />);
    fill("Password", "a long enough passphrase");
    submit("Choose a new password");
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toBe(
        "This reset link has expired. Request a new one.",
      );
    });
    expect(calls[0]).toEqual({
      url: "/api/auth/reset-password",
      body: { token: "r1", password: "a long enough passphrase" },
    });
  });
});

describe("AuthScreen sign-up terms and pause", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });
  it("links the terms and privacy words to real pages, no raw placeholders", () => {
    render(<AuthScreen locale="en" mode="signup" />);
    const terms = screen.getByRole("link", { name: "Terms of Service" });
    const privacy = screen.getByRole("link", { name: "Privacy Policy" });
    expect(terms.getAttribute("href")).toBe("/en/terms");
    expect(privacy.getAttribute("href")).toBe("/en/privacy");
    expect(document.body.textContent).not.toMatch(/\{terms\}|\{privacy\}/);
  });
  it("uses the Arabic paths in Arabic", () => {
    render(<AuthScreen locale="ar" mode="signup" />);
    expect(screen.getByRole("link", { name: "شروط الاستخدام" }).getAttribute("href")).toBe(
      "/ar/terms",
    );
  });
  it("shows only the paused text, no form, when sign-up is closed", () => {
    render(<AuthScreen locale="en" mode="signup" paused />);
    expect(screen.getByRole("status").textContent).toMatch(/paused/);
    expect(document.querySelector("form")).toBeNull();
  });
  it("offers a login link from the paused sign-up page", () => {
    render(<AuthScreen locale="en" mode="signup" paused />);
    const link = screen.getByRole("link", { name: "Log in" });
    expect(link.getAttribute("href")).toBe("/en/login");
    expect(screen.getByText(/Already have an account\?/)).toBeTruthy();
  });
  it("offers a login link from the paused sign-up page in Arabic", () => {
    render(<AuthScreen locale="ar" mode="signup" paused />);
    const link = screen.getByRole("link", { name: "تسجيل الدخول" });
    expect(link.getAttribute("href")).toBe("/ar/login");
  });
  it("login is not affected by the pause flag", () => {
    render(<AuthScreen locale="en" mode="login" paused />);
    expect(document.querySelector("form")).not.toBeNull();
  });
});
