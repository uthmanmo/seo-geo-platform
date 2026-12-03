# Global Market, Languages, Payments, Legal & Marketing-Site SEO
Draft 2026-12-03. **All legal, tax and payment facts are TO VERIFY with a qualified lawyer/accountant and the providers' own docs.** No market sizes or statistics are asserted.

## 1. Strategy: global product, Arabic-first wedge
- Build global from day one (i18n, currencies, time zones, data model), launch where we have an unfair advantage: Arabic-speaking markets (GCC first: Saudi Arabia, UAE, Kuwait, Qatar, Bahrain, Oman; then Egypt, Jordan, Morocco, etc.), and English for global agencies and the Arabic diaspora.
- Rationale (hypothesis, to validate with user interviews + sign-up data): Arabic SEO/GEO needs (spelling variants, dialect prompts, RTL reports) are underserved by global tools; English gives global reach for the GEO features.

## 2. Language rollout

| Stage | Languages | Gate to enter |
|---|---|---|
| Launch | ar (default), en | native review AR; pseudo-locale tests green |
| Stage 2 | fr (Maghreb + global), tr | demand signal (waitlist/sign-ups by locale) + native reviewer |
| Stage 3 | es, id, ur, fa, pt, de (Part 1 §5) | same + font coverage (ur/fa = Arabic script; Nastaliq style decision for Urdu TO DECIDE) |

Each new language: catalog complete, native review, fonts, plurals, date/number formats, legal pages translated or language-prevails clause, marketing pages with hreflang, support capability.
Separate: **data languages** (what keywords/prompts we analyse) can expand faster than UI languages.

## 3. Currencies & payments (TO VERIFY everything)
- Prices stored per currency in a price catalog (no FX on the fly for charging); display currency from user's region or selection. Candidate currencies: SAR, AED, KWD, QAR, BHD, OMR, EGP, USD, EUR, GBP (decision when billing ships).
- KWD/BHD/OMR use 3 minor units (TO VERIFY ISO 4217) → money stored as integer minor units with currency exponent; never floats.
- Local methods to evaluate (availability via chosen provider TO VERIFY): mada (KSA), Apple Pay, Google Pay, STC Pay (KSA), KNET (Kuwait), Fawry/Meeza (Egypt), BNPL (Tabby/Tamara — merchant eligibility TO VERIFY), cards globally.
- Provider candidates to evaluate in an ADR: regional (e.g. Moyasar, HyperPay, Tap, PayTabs, Checkout.com) vs global merchant-of-record (e.g. Paddle, Lemon Squeezy) vs Stripe (entity/country availability TO VERIFY). Merchant-of-record reduces global tax burden — trade-offs TO VERIFY.
- Credits shown alongside currency ("what a credit buys"); credit accounting per ADR-005 (not here).

## 4. Legal & compliance by region (TO VERIFY with lawyer)

| Region | Items to review |
|---|---|
| Saudi Arabia | PDPL (Personal Data Protection Law) + implementing regulations, SDAIA guidance, cross-border transfer rules, data-residency expectations for some customers; ZATCA e-invoicing (FATOORA) obligations when invoicing in KSA; VAT registration thresholds; CITC/CST rules if relevant; commercial registration |
| UAE | Federal PDPL; DIFC/ADGM data protection laws if entity there; VAT |
| Other GCC | Bahrain PDPL, Qatar data protection law, Oman PDPL, Kuwait regulations — applicability TO VERIFY |
| Egypt | Personal Data Protection Law + executive regulations status TO VERIFY |
| EU/EEA/UK | GDPR / UK GDPR: lawful basis, DPA with customers, SCCs for transfers, DPO assessment, cookie consent (ePrivacy), EU AI Act transparency duties for AI features — scope TO VERIFY |
| US | CCPA/CPRA and other state laws (thresholds TO VERIFY); CAN-SPAM for emails |
| Global | Consumer subscription rules (auto-renewal disclosures, cancellation), accessibility laws (e.g. European Accessibility Act applicability TO VERIFY), export controls, sanctions screening via payment provider |

Product implications we build regardless: consent manager (granular, region-aware), data export (JSON/CSV), account deletion with grace period, DPA + subprocessors page, records of processing, retention schedule per data type, region tag on workspace for future residency, AI disclosures (what's AI-generated), audit log.

## 5. SEO of the marketing site itself
- URLs: `/{locale}/{slug}` with localized slugs (Arabic slugs allowed; percent-encoded in sitemaps; consistent canonical form TO DECIDE: Arabic vs transliterated — test both on a few pages).
- `hreflang` for every locale + `x-default` → language picker or `/en/`; reciprocal links; only between true equivalents.
- `<html lang="ar" dir="rtl">` / `lang="en" dir="ltr"`; region variants (ar-SA, ar-EG) only if content actually differs.
- Sitemaps per locale + index; image sitemaps for tools; RSS for blog/changelog.
- Structured data: Organization, WebSite (+ SearchAction if site search), SoftwareApplication (no fake ratings), Article, BreadcrumbList, FAQPage only for visible FAQs, HowTo where valid (rich result support TO VERIFY).
- Performance budgets (Part 4 §15.3); static generation; CDN.
- Programmatic pages only with real value (e.g. glossary terms, Google updates entries, tool pages) — no thin doorway pages.
- GEO for ourselves: llms.txt, clear entity info, methodology page, consistent brand naming across AR/EN ("رصد" + "Rasad"), allow reputable AI crawlers (policy decision TO DECIDE), monitor our own AI visibility with our product (dogfooding).
- Search Console + Bing Webmaster Tools set up for each locale property.

## 6. Time zones, calendars, formats
User TZ and workspace TZ (reports). Week start setting. Gregorian calendar default; Hijri display option P4+ (TO DECIDE; `Intl` `islamic-umalqura` support TO VERIFY across browsers). Numbers: Latin default in tables, user setting for Arabic-Indic. Phone numbers E.164. Addresses free-form.

## 7. Global architecture hooks (detail in system-architecture.md §8)
Region tag on workspace; CDN for static + edge caching of marketing; crawl workers deployable per region (crawl from target country improves SERP/geo accuracy — provider-based for SERP anyway); data residency option (e.g. KSA region) as a future enterprise feature once a provider with in-Kingdom hosting is chosen (options TO VERIFY).

---
## 8. Saudi Arabia as home market (decision 2026-12-03) — TO VERIFY with KSA counsel
Company: CR (Ministry of Commerce), ZATCA VAT + Fatoora e-invoicing (payments-architecture.md §10), PDPL/SDAIA (security-architecture.md §17), Saudi Business Platform / licensing for software/IT activities (TO VERIFY), SAIP trademark registration for "Rasad / رصد" (TO VERIFY), Arabic as the legally prevailing language of consumer-facing terms in KSA (TO VERIFY).
Payments: SAR primary currency; mada, Apple Pay, STC Pay, cards via a KSA PSP; other GCC currencies later.
Calendar: Gregorian default; Hijri (Umm al-Qura) display option in Settings (Intl `islamic-umalqura` support TO VERIFY); invoices dated per ZATCA rules (Gregorian — TO VERIFY).
Language tiers and global copy: see global-user-copy-system.md.

## 9. Global access + instant language switching (decision 2026-12-03, Othman t571u: «أي حد يقدر يدخل على الموقع من العالم كله ويتغير باللغة بتاعته مباشرة»)
Applies to **marketing and app**.
### 9.1 URL model
- Every localized page lives under a locale prefix: `/{locale}/…` with `ar` (default), `en`, then rollout locales (`fr, es, tr, ur, id, de, pt-BR, hi`). The root `/` never serves content. It redirects with **302 + `Vary: Accept-Language, Cookie`** to the negotiated locale (search bots get the `x-default` landing, see below).
- Market is separate from language: `?market=` is not used for SEO. Pricing currency is derived (9.4). Regional variants are only added if content differs (e.g. `pt-BR`).
- The app uses the same prefix: `/{locale}/app/...`. Switching locale changes only the prefix.
### 9.2 Detection order (first match wins)
1. Explicit choice: signed-in `user.locale` (server) **or** the `NEXT_LOCALE` cookie (1 year, `SameSite=Lax`, `Secure`) set by the switcher.
2. URL prefix (if the user arrived on a localized URL, we respect it and never auto-redirect away from an explicit URL).
3. `Accept-Language` (negotiated with `@formatjs/intl-localematcher` against enabled locales, "best fit").
4. Geo hint (CDN header, e.g. `CF-IPCountry`/`x-vercel-ip-country`, provider TO DECIDE), used only to pick between equally ranked languages, and for the **currency/market default**, never to force a language.
5. Fallback `ar`, or `en` if Accept-Language is Latin-only (DECISION: keeps non-Arabic visitors from landing on Arabic).
- **Bots:** no locale redirects based on Accept-Language/geo for known crawlers. They crawl the explicit URLs plus hreflang. `x-default` points to a language-chooser root page (`/` with links), or to `/en` (TO DECIDE; recommended: a lightweight chooser with auto-redirect for humans only).
- **Soft suggestion instead of a hard redirect** when the user lands on an explicit URL in a different language from their preference: a dismissible banner "This page is available in العربية — Switch" (shown once per session, remembered).
### 9.3 Switcher: same page, same state
- A visible switcher in the header (marketing) and the app shell plus user menu, showing native names via `Intl.DisplayNames` (العربية, English, Français…) with no flags (languages ≠ countries).
- On switch: `router.replace(samePathWithNewPrefix + search + hash, { scroll: false })`. App state is preserved because filters/sort/tabs live in the URL, and form drafts persist in sessionStorage keyed by route. Open dialogs re-render translated. The cookie is updated, and `PATCH /me {locale}` is called if signed in.
- Localized slugs (marketing/blog): the switcher maps to the **linked translation** (CMS link). If none exists, go to the locale's section index, with a notice "Not yet available in Français".
- Instant: message bundles for enabled locales are code-split per namespace and **prefetched on switcher hover/focus**. Target: switch < 300 ms p75 on 4G after prefetch (budget, TO VERIFY in perf tests).
### 9.4 Direction, formatting, currency
- `<html lang dir>` is set server-side per locale (`ar, ur` → `rtl`). Layout uses logical CSS properties only. Icons that imply direction are mirrored via a `data-dir` utility. Motion directions are mirrored (motion spec). The dir change applies without a flash of wrong direction (server-rendered).
- Numbers/dates/relative time through `Intl` with the user locale. The user can override number system (Latin vs Arabic-Indic digits) and calendar (Gregorian default; Hijri display optional), and the time zone defaults to the browser TZ.
- **Currency** is independent of language: default from geo country (SA → SAR, EU → EUR, else USD; table TO DECIDE), user-changeable on pricing, and the final charged currency is shown by the provider (Paddle localized prices / Tap SAR).
### 9.5 SEO correctness
- `hreflang` for each enabled locale + `x-default`, reciprocal and self-referencing, emitted in HTML head and sitemaps. Canonical = self per locale (never cross-locale canonicals). Untranslated pages are `noindex` in that locale or not generated at all (preferred).
- Locales below the coverage threshold are not listed in hreflang or the switcher (global-user-copy-system.md §6).
### 9.6 Edge & performance
Middleware runs at the edge: cookie → prefix → Accept-Language → geo. CDN cache key includes the path (locale prefix) only, never Accept-Language for HTML pages served under explicit prefixes. The root redirect is uncached or `Vary`-cached. Multi-region delivery per system-architecture §8.
### 9.7 Acceptance tests (Playwright)
1. A first visit with `Accept-Language: fr-FR,fr;q=0.9` → `/fr` (if fr is enabled), else `/en`.
2. The cookie `NEXT_LOCALE=ar` overrides `Accept-Language: en`.
3. An explicit `/en/pricing` is never redirected; a banner is suggested only if the preference differs.
4. Switching on `/en/app/w/x/audit?f[severity]=critical#issue-12` lands on `/ar/app/w/x/audit?f[severity]=critical#issue-12` with the same scroll and filters, `dir=rtl`.
5. Googlebot UA gets no geo/Accept-Language redirects; hreflang is reciprocal (sitemap validator).
6. Numbers/currency render per locale (snapshot), with a no-flash-of-wrong-dir check.
