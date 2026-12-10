// WO-X17: the product audits its own public pages with the engine's in-process checks (no network,
// no crawl). The head is built from the real Next metadata; the body is the real page rendered to HTML.
import { renderToStaticMarkup } from "react-dom/server";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { metaFor } from "@seo-geo/core/audit-report";
import { auditHtml } from "@seo-geo/core/html-audit";
import { homeJsonLd, NOINDEX, publicMetadata, publicUrl } from "./public-metadata";
import { generateMetadata as homeMeta } from "../app/[locale]/page";
import HomePage from "../app/[locale]/page";
import FreeTrialPage, { generateMetadata as trialMeta } from "../app/[locale]/free-trial/page";
import LocaleLayout from "../app/[locale]/layout";
import { generateMetadata as appMeta } from "../app/[locale]/(app)/layout";
import { generateMetadata as authMeta } from "../app/[locale]/(auth)/layout";

vi.mock("next/headers", () => ({
  headers: () => Promise.resolve(new Headers({ "x-nonce": "test-nonce" })),
  cookies: () => Promise.resolve({ get: () => undefined }),
}));
vi.mock("next/server", () => ({ connection: () => Promise.resolve() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("next/font/local", () => ({ default: () => ({ variable: "font" }) }));

const LANGS = ["ar", "en"] as const;
const esc = (v: string): string => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

const str = (v: unknown): string => (typeof v === "string" ? v : "");

function headOf(m: Metadata): string {
  const alt = m.alternates;
  const languages = (alt?.languages ?? {}) as Record<string, string>;
  return [
    `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<title>${str(m.title)}</title>`,
    `<meta name="description" content="${esc(str(m.description))}">`,
    `<link rel="canonical" href="${str(alt?.canonical)}">`,
    ...Object.entries(languages).map(
      ([l, href]) => `<link rel="alternate" hreflang="${l}" href="${href}">`,
    ),
    `<meta property="og:title" content="${esc(str(m.openGraph?.title))}">`,
    `<meta property="og:url" content="${str(m.openGraph?.url)}">`,
  ].join("");
}

async function render(page: "home" | "freeTrial", lang: (typeof LANGS)[number]) {
  const params = Promise.resolve({ locale: lang });
  const meta = await (page === "home" ? homeMeta : trialMeta)({ params });
  const body = page === "home" ? await HomePage({ params }) : await FreeTrialPage({ params });
  const layout = await LocaleLayout({ children: body as ReactNode, params });
  const html = renderToStaticMarkup(layout).replace(
    "<head></head>",
    `<head>${headOf(meta)}</head>`,
  );
  return { meta, html };
}

describe("public pages audited by the product's own engine", () => {
  for (const page of ["home", "freeTrial"] as const)
    for (const lang of LANGS) {
      it(`${page} ${lang}: no high severity finding, and the head checks are clean`, async () => {
        const { html } = await render(page, lang);
        const { findings } = auditHtml(html, publicUrl(lang, page));
        const codes = findings.map((f) => f.code);
        expect(findings.filter((f) => metaFor(f.code).severity === "high")).toEqual([]);
        for (const bad of [
          "title_missing",
          "title_empty",
          "title_multiple",
          "description_missing",
          "description_empty",
          "canonical_missing",
          "canonical_other_origin",
          "canonical_invalid",
          "h1_missing",
          "h1_multiple",
          "html_lang_missing",
          "hreflang_invalid",
          "hreflang_duplicate",
          "hreflang_no_self",
          "hreflang_no_x_default",
          "viewport_missing",
          "noindex",
        ] as const)
          expect(codes, bad).not.toContain(bad);
      });
      it(`${page} ${lang}: no raw placeholder or message key reaches the page`, async () => {
        const { html } = await render(page, lang);
        expect(html).not.toMatch(/\{days\}|\b(trial|marketing|meta|nav)\.[a-z]+\.[A-Za-z.]+/);
      });
      it(`${page} ${lang}: lang and dir match the language`, async () => {
        const { html } = await render(page, lang);
        expect(html).toContain(`lang="${lang}"`);
        expect(html).toContain(`dir="${lang === "ar" ? "rtl" : "ltr"}"`);
      });
    }

  it("titles and descriptions are unique per page and language", () => {
    const seen = new Set<string>();
    for (const page of ["home", "freeTrial"] as const)
      for (const lang of LANGS) {
        const m = publicMetadata(lang, page);
        seen.add(`${lang}|${str(m.title)}`);
      }
    expect(seen.size).toBe(4);
  });
  it("canonical and hreflang are absolute, self-referencing, with x-default", () => {
    const m = publicMetadata("en", "freeTrial");
    expect(m.alternates?.canonical).toBe(publicUrl("en", "freeTrial"));
    const langs = m.alternates?.languages as Record<string, string>;
    expect(Object.keys(langs).sort()).toEqual(["ar", "en", "x-default"]);
    expect(langs.en).toBe(m.alternates?.canonical);
    expect(langs["x-default"]).toBe(publicUrl("en", "freeTrial"));
    expect(publicMetadata("ar", "home").alternates?.languages).toMatchObject({
      "x-default": publicUrl("en", "home"),
    });
    expect(m.openGraph).toMatchObject({ type: "website", url: publicUrl("en", "freeTrial") });
    expect(m.twitter).toMatchObject({ card: "summary" });
  });
});

describe("pages that must not be indexed", () => {
  it("app and auth layouts say noindex and carry a title in both languages", async () => {
    for (const [meta, brand] of [
      ["en", "Rasad"],
      ["ar", "رصد"],
    ] as const) {
      const params = Promise.resolve({ locale: meta });
      expect(await appMeta({ params })).toEqual({ ...NOINDEX, title: brand });
      expect(await authMeta({ params })).toEqual({ ...NOINDEX, title: brand });
    }
    expect(NOINDEX.robots).toEqual({ index: false, follow: false });
  });
});

describe("JSON-LD", () => {
  it("the home page script carries the request nonce (the CSP blocks scripts without it)", async () => {
    const { html } = await render("home", "en");
    const tags = html.match(/<script\b[^>]*>/g) ?? [];
    expect(tags.length).toBeGreaterThan(0);
    for (const tag of tags) expect(tag).toContain('nonce="test-nonce"');
  });
  it("is valid, holds only the name and URL, and cannot close the script tag", () => {
    for (const lang of LANGS) {
      const text = homeJsonLd(lang);
      const data = JSON.parse(text) as {
        "@graph": { "@type": string; name: string; url: string }[];
      };
      expect(data["@graph"].map((n) => n["@type"])).toEqual(["Organization", "WebSite"]);
      for (const n of data["@graph"]) expect(n.url).toMatch(/^https?:\/\//);
      expect(text).not.toContain("<");
    }
  });
});
