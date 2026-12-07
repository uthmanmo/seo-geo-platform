import { render } from "@testing-library/react";
import axe from "axe-core";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { AuthScreen } from "./auth-screen";
import { CrawlerPage } from "./crawler-page";
import { LegalPage } from "./legal-page";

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
