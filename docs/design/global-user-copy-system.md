# Global User Copy System — UX writing, localization & message catalog
Draft 2026-12-03 (Othman: "user-facing texts must be global"). Applies to every string users see: UI, emails, notifications, errors, marketing, PDFs, MCP tool messages. Seed catalog: `catalog-seed/` (541 keys in 30 namespaces, ar + en complete; fr, es, tr, ur, id, de, pt-BR, hi as `null` placeholders that fall back per §6). Market figures are **TO VERIFY**; nothing here is a statistic.

## 1. Voice (global) and tone (per context)
Voice is constant: clear, confident, warm, honest, quick (Part 1 §1). Tone adapts:

| Context | Tone | Example EN | Example AR |
|---|---|---|---|
| Success | warm, brief | Saved. | تم الحفظ. |
| Error | calm, specific, helpful | We couldn't connect. Check your internet and try again. | تعذّر الاتصال. تحقّق من الإنترنت وحاول مجدداً. |
| Security | serious, reassuring | For your safety, sign-ins are paused for 15 minutes.* | حفاظاً على أمانك، أوقفنا الدخول 15 دقيقة.* |
| Data/insight | precise, humble about uncertainty | Mentioned in 3 of 5 runs. | ذُكرت في 3 من 5 محاولات. |
| Marketing | confident, never hype | See where you stand — free. | اعرف مكانك مجاناً. |

*numbers in examples are illustrations; real values come from config.

### 1.1 Tone notes per market (validate with native reviewers)
- **Arabic (all markets):** Modern Standard Arabic, simple and neutral; address the user in the masculine-default imperative only where unavoidable — prefer gender-neutral constructions (verbal nouns: «إضافة موقع» rather than «أضِف موقعاً» on buttons; full sentences may use imperative). Avoid Gulf/Egyptian dialect in UI; dialects only as data (prompt sets). Avoid overly formal or religious formulas in UI; greetings neutral («مرحباً»).
- **English (global):** plain international English; US spelling (decision; TO DECIDE if UK); no idioms, sports metaphors, or culture-specific jokes.
- **French:** vouvoiement in UI; space before ; : ! ? per French typography (narrow NBSP).
- **Spanish:** neutral/international Spanish (usted vs tú TO DECIDE with reviewers; many SaaS use tú).
- **Turkish:** formal "siz"; watch dotted/dotless i casing (`toLocaleUpperCase('tr')`).
- **Urdu:** Nastaliq font decision TO DECIDE; RTL; formal "آپ".
- **Indonesian:** formal but friendly; no plural forms needed.
- **German:** formal "Sie" (TO DECIDE); long compounds → +35–40% expansion.
- **Portuguese (Brazil):** "você"; separate from pt-PT.
- **Hindi:** Devanagari; formal "आप"; Latin brand terms allowed.

## 2. Plain-language & inclusive rules
1. Lead with the outcome; one idea per sentence; aim ≤ 20 words per sentence (guideline).
2. Use the words users use ("site" not "property", "AI answers" not "LLM outputs"); jargon only with a tooltip definition from the glossary (§9).
3. Buttons = verb + object ("Add site" / «إضافة موقع»); never "Click here" / «اضغط هنا»; links describe the destination.
4. No blame ("That code didn't work", not "You entered a wrong code").
5. Inclusive: gender-neutral wording, no assumptions about family, religion, region, ability; names fields accept any script and single names; no "first/last name" split.
6. No idioms, puns, slang, or culture-bound metaphors; no emoji in system text (allowed in marketing sparingly).
7. Numbers, dates, currencies never inside translatable prose as literals — always placeholders formatted by `Intl`.
8. Never concatenate strings or reuse a string in a different context (each context its own key).
9. Honest claims only: no invented numbers, no "#1", no "guaranteed rankings".
10. Accessibility: alt text and aria-labels are translated keys; reading level kept simple.

## 3. Length-expansion budgets (design + QA)

| Source EN length | Allow expansion | Notes |
|---|---|---|
| ≤ 10 chars | up to +200% | short labels balloon (e.g. "Off" → longer words) |
| 11–20 | +80–100% | buttons, tabs |
| 21–70 | +40–60% | helper text |
| > 70 | +30–40% | paragraphs |

Arabic often shorter in characters but taller (line-height 1.75); German/French/Portuguese often longest (guideline values from common localization practice — TO VERIFY with our pseudo-locale results). Rules: no fixed-width text containers; truncate only with tooltip + full text available; test with `en-XA` pseudo-locale (+40% padding, accented chars) and `ar-XB` (RTL pseudo).

## 4. ICU MessageFormat rules
- **Plurals:** always `{count, plural, …}` with all CLDR categories for the locale. Arabic needs `zero, one, two, few, many, other`; English `one, other`; French `one, many, other` (TO VERIFY CLDR); Indonesian `other` only. Use `#` for the formatted number.
- **Ordinals:** `{position, selectordinal, …}` (EN: one/two/few/other). Arabic ordinals in UI are expressed as «المرتبة {position}» rather than ordinal words (decision; avoids gender agreement issues).
- **Gender/select:** `{gender, select, female {…} male {…} other {…}}` only where the user explicitly provided a preference; default to neutral phrasing. Arabic verb agreement for third parties ("{name} joined") uses neutral constructions where possible («انضم {name}» masculine default is common; reviewer to decide per string — mark `needsGenderReview`).
- **Nested messages** allowed max 2 levels; translators see full context via `description`.
- **Rich text** via tags (`<link>Terms</link>`) never HTML.
- Validation in CI: syntax parse for all locales, placeholder parity with source, plural categories complete for each locale.

## 5. Bidi, numbers, dates, currency, calendars
- `dir` on `<html>`; components use logical CSS; isolate user/brand/URL/number content with `<bdi>` or `dir="auto"`; for plain strings in attributes/notifications use Unicode isolates (FSI U+2068 … PDI U+2069).
- Punctuation: Arabic comma «،», question mark «؟», semicolon «؛»; quotes «» in Arabic and French.
- **Numerals:** user setting — Western (0-9, default in tables/data) or Arabic-Indic (٠-٩) via `Intl.NumberFormat(locale, { numberingSystem: 'latn'|'arab' })`; inputs accept both and normalize.
- **Dates/times:** `Intl.DateTimeFormat` with user locale + time zone; relative times via `Intl.RelativeTimeFormat`; never hand-built formats; ISO 8601 in APIs.
- **Calendars:** Gregorian default; Hijri Umm al-Qura display option (`ca-islamic-umalqura`, browser support TO VERIFY) — shown as secondary date in reports when enabled; invoices follow legal rules (payments-architecture.md §10).
- **Currency:** `Intl.NumberFormat(locale, { style:'currency', currency })`; amounts from integer minor units; currency code shown where ambiguous (e.g. "SAR" vs symbol).
- **Lists/units:** `Intl.ListFormat`, `Intl.PluralRules`, `Intl.DisplayNames` for country/language names (localized market selector).
- **Sorting/search:** ICU collation per ADR-002 decision; Arabic normalization for matching only (ADR-D14).

## 6. Locale negotiation & fallback
Order: user setting → URL locale → cookie → `Accept-Language` → `ar` (default). Fallback chain per key: requested locale → regional parent (pt-BR → pt) → `en` → `ar`? **Decision:** fallback to `en` for Latin-script locales (fr, es, tr, id, de, pt-BR, hi) and to `ar` for Arabic-script locales (ur, fa) only if `ur` reviewers agree (TO DECIDE; default `en`). Missing keys are logged (count per locale) and never shown as raw keys in production; locales are only selectable when ≥ the coverage threshold for P0 namespaces (threshold TO DECIDE, e.g. "100% of auth + errors").

## 7. Language rollout tiers (justification criteria; market data TO VERIFY)
Criteria: (a) fit with our Arabic-first/MENA strategy, (b) size of online/SEO market and agency density, (c) competitor localization gaps, (d) script/RTL synergy with existing work, (e) availability of native reviewers, (f) payment/legal readiness.

| Tier | Locales | Rationale (to validate) |
|---|---|---|
| T1 (launch) | ar (default), en | home market KSA/GCC + global English GEO audience |
| T2 | fr, es, pt-BR, tr, id | fr = Maghreb + Francophone Africa + Europe; es/pt-BR = large Latin American SEO/agency markets; tr = large digital market near MENA; id = large population with growing SEO market |
| T3 | ur, hi, de | ur reuses Arabic-script/RTL work (Pakistan, diaspora); hi for India's large market; de for high-value European agencies |
| T4 (demand) | fa, ms, ru, it, ja, ko, others | by sign-up/waitlist signals |

Entry gate per locale: catalog coverage threshold, native review passed, font coverage, legal pages translated (or prevailing-language clause), support readiness, hreflang pages.

## 8. Translation workflow
1. Developers add keys in `en` + `ar` (both required; CI blocks otherwise) with `description` (context, where shown, max length, placeholders meaning).
2. Extraction & validation: FormatJS CLI / next-intl tooling (TO VERIFY) → syntax, placeholder parity, plural categories.
3. TMS: start with Git-based JSON + a free/open TMS (e.g. Weblate self-hosted or Tolgee — licences/free tiers TO VERIFY) or Crowdin/Lokalise later (pricing TO VERIFY). Machine translation only as a draft for T2+ locales, **never shipped without native review**.
4. Pseudo-localization in CI (`en-XA`, `ar-XB`) + screenshots of key screens per locale.
5. **Native review gate:** each new/changed string reviewed by a native speaker (status `reviewed` in metadata) before a locale is enabled for users; Arabic P0 strings need review before launch.
6. **LQA (linguistic QA) rubric** per locale release (score /10, minimum 9 — same discipline as Part 4 §17):

| Dimension | Weight | Full marks when |
|---|---|---|
| Accuracy | 2 | meaning matches source; no omissions |
| Fluency/naturalness | 2 | reads as written natively, not translated |
| Terminology | 1.5 | glossary terms used consistently |
| Style/tone | 1 | matches §1 for the locale |
| Locale conventions | 1 | numbers, dates, punctuation, quotes correct |
| Length/layout | 1 | no truncation/overflow in screenshots |
| Placeholders/ICU | 1 | all placeholders/plurals correct |
| Inclusivity | 0.5 | neutral, respectful |

Critical errors (wrong meaning in security/payment/legal text, broken placeholder) = fail regardless of score.
7. Release: locale flag on → monitor missing-key logs and user feedback.

## 9. Glossary (seed — reviewers may refine; keep consistent in UI, docs, emails)

| Term (EN) | Arabic | French | Spanish | Turkish | Note |
|---|---|---|---|---|---|
| SEO | تحسين محركات البحث (السيو) | SEO | SEO | SEO | keep acronym in all |
| GEO (Generative Engine Optimization) | تحسين الظهور في محركات الذكاء الاصطناعي (GEO) | GEO | GEO | GEO | define in tooltip |
| AI visibility | الظهور في الذكاء الاصطناعي | visibilité IA | visibilidad en IA | yapay zekâ görünürlüğü | |
| AI answer | إجابة الذكاء الاصطناعي | réponse IA | respuesta de IA | yapay zekâ yanıtı | |
| Share of AI voice | حصة الظهور في إجابات الذكاء الاصطناعي | part de voix IA | cuota de voz en IA | yapay zekâ ses payı | |
| Mention rate | نسبة الذكر | taux de mention | tasa de mención | bahsedilme oranı | |
| Citation | استشهاد (مصدر مذكور) | citation | cita | atıf | |
| Prompt | موجّه / سؤال | prompt | prompt | istem | Arabic UI uses «سؤال» in simple contexts |
| Site audit | فحص الموقع | audit de site | auditoría del sitio | site denetimi | |
| Issue | مشكلة | problème | problema | sorun | |
| Crawl | زحف | exploration | rastreo | tarama | |
| Keyword | كلمة مفتاحية | mot-clé | palabra clave | anahtar kelime | |
| Search volume | حجم البحث | volume de recherche | volumen de búsqueda | arama hacmi | |
| Keyword difficulty | صعوبة الكلمة | difficulté du mot-clé | dificultad | anahtar kelime zorluğu | |
| Ranking / position | الترتيب | position | posición | sıralama | |
| Backlink | رابط خلفي | backlink | backlink | geri bağlantı | |
| Structured data / schema | البيانات المنظّمة | données structurées | datos estructurados | yapılandırılmış veri | |
| Core Web Vitals | مؤشرات أداء الويب الأساسية | Core Web Vitals | Core Web Vitals | Core Web Vitals | keep EN term + AR gloss |
| Workspace | مساحة العمل | espace de travail | espacio de trabajo | çalışma alanı | |
| Credits | الرصيد | crédits | créditos | krediler | AR uses «الرصيد» (balance) and «رصيد» unit |
| Two-step verification | التحقق بخطوتين | validation en deux étapes | verificación en dos pasos | iki adımlı doğrulama | |
| Passkey | مفتاح المرور | clé d'accès | llave de acceso | geçiş anahtarı | follow OS vendor terms per locale (TO VERIFY) |
| Free trial | تجربة مجانية | essai gratuit | prueba gratuita | ücretsiz deneme | |

Other T2/T3 locales: glossary columns added at locale onboarding by native reviewers.

## 10. Catalog structure & placeholders for future locales
- Files: `messages/{locale}/{namespace}.json` (30 namespaces in seed: a11y, admin, auth, command, common, consent, credits, email, errors, format, help, invite, marketing, members, nav, notifications, onboarding, roles, security, settings, sites, system, toast, today, tools, trial, empty, site, i18n, pricing).
- Future locales exist as files with `null` values → runtime treats `null` as missing → fallback (§6). This keeps key parity visible in diffs and lets the TMS show progress.
- Metadata (descriptions, max length, review status) in `messages/_meta/{namespace}.json` (to be created in T0.9).
- Regenerate seed from specs: `python3 catalog-seed/generate.py` (seed tool for docs; in the repo, catalogs are edited directly after import).
- Arabic seed strings flagged `needsNativeReview: true` until reviewed.

## 11. Language switching copy & rules (2026-12-03; detail in global-market-and-i18n.md §9)
- The switcher label is a globe icon + current language native name (no flags). The menu lists native names with the English name as a secondary line for Latin users (e.g. "Français — French").
- Suggestion banner keys: `i18n.suggest.title` = EN "This page is available in {language}." / AR «هذه الصفحة متاحة باللغة {language}.», `i18n.suggest.switch` = "Switch" / «تبديل», `i18n.suggest.dismiss` = "Stay in {current}" / «البقاء على {current}».
- Not translated yet: `i18n.notAvailable` = "This page isn't available in {language} yet. Showing the closest section." / «هذه الصفحة غير متاحة بعد باللغة {language}. نعرض لك أقرب قسم.»
- Language preference saved: `i18n.saved` = "Language updated." / «تم تحديث اللغة.»
- Currency selector (pricing): `pricing.currency.label` = "Currency" / «العملة», with a note: "The final amount in your currency is shown at checkout." / «يظهر المبلغ النهائي بعملتك عند الدفع.»
- Detection order updated: user setting/cookie → URL → Accept-Language → geo hint (tie-break only) → `ar`, or `en` for Latin-only Accept-Language (supersedes §6 "Order").
