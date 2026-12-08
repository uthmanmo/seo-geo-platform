import { render } from "@testing-library/react";
import axe from "axe-core";
import type { ComponentProps, ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { vi } from "vitest";
import { AuthScreen } from "./auth-screen";
import { CrawlerPage } from "./crawler-page";
import { LegalPage } from "./legal-page";
import { OnboardingForm, type OnboardingLabels } from "./onboarding-form";
import { ProfileForm, type ProfileLabels } from "./profile-form";
import { WorkspaceTabs } from "./workspace-tabs";

vi.mock("next/navigation", () => ({
  usePathname: () => "/en/w/demo/sites",
}));

// Accessibility checks with axe-core on the rendered markup (jsdom, no browser). axe cannot judge
// colour contrast or layout in jsdom, so those rules are off here: contrast is covered by
// `pnpm --filter @seo-geo/ui contrast` on the tokens. A browser run (X13) is still open.
// Any violation of any impact fails the test.
const OPTIONS = { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } };

async function violations(ui: ReactElement): Promise<string[]> {
  const { container } = render(ui);
  const result = await axe.run(container, OPTIONS);
  return result.violations.map(
    (v) => `${v.id} (${v.impact ?? "n/a"}): ${String(v.nodes.length)} node(s)`,
  );
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("axe: public pages have no violations", () => {
  for (const lang of ["en", "ar"] as const) {
    for (const kind of ["terms", "privacy", "contact"] as const) {
      it(`legal ${kind} ${lang}`, async () => {
        expect(await violations(<LegalPage lang={lang} kind={kind} />)).toEqual([]);
      });
    }
    it(`crawler ${lang}`, async () => {
      expect(await violations(<CrawlerPage lang={lang} />)).toEqual([]);
    });
    for (const mode of ["login", "signup", "forgot"] as const) {
      it(`auth ${mode} ${lang}`, async () => {
        expect(await violations(<AuthScreen locale={lang} mode={mode} />)).toEqual([]);
      });
    }
  }
});

const ONBOARDING_LABELS: OnboardingLabels = {
  name: "Workspace name",
  slug: "Workspace URL",
  slugHint: "Lowercase letters and dashes.",
  submit: "Create workspace",
  errors: {
    invalid: "Check the fields.",
    slugTaken: "That URL is taken.",
    unverified: "Verify your email first.",
    generic: "Something went wrong.",
    rateLimited: "Too many tries.",
  },
};

const PROFILE_LABELS: ProfileLabels = {
  name: "Display name",
  language: "Language",
  languageAr: "Arabic",
  languageEn: "English",
  numerals: "Numerals",
  numeralsLatn: "Western",
  numeralsArab: "Arabic",
  submit: "Save",
  saved: "Saved.",
  invalid: "Check the fields.",
  failed: "Save failed.",
  rateLimited: "Too many tries.",
};

const NOOP_ACTION: ComponentProps<typeof OnboardingForm>["action"] = (previous) =>
  Promise.resolve(previous);
const NOOP_PROFILE_ACTION: ComponentProps<typeof ProfileForm>["action"] = (previous) =>
  Promise.resolve(previous);

describe("axe: signed-in screens have no violations", () => {
  it("onboarding form", async () => {
    expect(
      await violations(<OnboardingForm labels={ONBOARDING_LABELS} action={NOOP_ACTION} />),
    ).toEqual([]);
  });
  it("profile form", async () => {
    expect(
      await violations(
        <ProfileForm
          labels={PROFILE_LABELS}
          action={NOOP_PROFILE_ACTION}
          initial={{ displayName: "Sam", locale: "en", numberingSystem: "latn" }}
          justSaved={false}
        />,
      ),
    ).toEqual([]);
  });
  it("workspace tab bar", async () => {
    expect(
      await violations(
        <WorkspaceTabs
          label="Workspace sections"
          tabs={[
            { href: "/en/w/demo/today", label: "Today" },
            { href: "/en/w/demo/sites", label: "Sites" },
            { href: "/en/w/demo/members", label: "Members" },
            { href: "/en/w/demo/settings", label: "Settings" },
          ]}
        />,
      ),
    ).toEqual([]);
  });
  for (const lang of ["en", "ar"] as const) {
    for (const mode of ["verify", "mfa", "reset"] as const) {
      it(`auth ${mode} ${lang}`, async () => {
        expect(await violations(<AuthScreen locale={lang} mode={mode} token="t1" />)).toEqual([]);
      });
    }
  }
});

describe("axe: the check itself works", () => {
  it("reports an input without a label and an image without alt", async () => {
    const found = await violations(
      <main>
        <input type="text" />
        <img src="data:," />
      </main>,
    );
    expect(found.some((v) => v.startsWith("label"))).toBe(true);
    expect(found.some((v) => v.startsWith("image-alt"))).toBe(true);
  });
});
