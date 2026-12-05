# UX supplement: standards checklist, fonts, native Arabic review (draft 2026-12-05)

Status: DRAFT by the assistant, on Othman's instruction of 2026-12-05 09:15. It adds to Part 1 §3.2, §5, §6 and Part 4 §15 and edits none of them. Each standard is cited by name. A claim is marked VERIFIED only if it was read from the source named next to it on 2026-12-05. Everything else is UNVERIFIED and must be read from the source before it becomes a gate.

## 1. Standards checklist

| Area | Standard (name) | What we commit to | Status |
|---|---|---|---|
| Accessibility | W3C WCAG 2.2, level AA (https://www.w3.org/TR/WCAG22/) | All AA success criteria on every shipped screen. Part 1 §6 already commits to AA | Standard exists: VERIFIED |
| Target size | WCAG 2.2 SC 2.5.8 Target Size (Minimum), AA | Pointer targets at least 24 by 24 CSS pixels, except the spacing, inline, user-agent and essential exceptions | VERIFIED from https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum |
| Focus | WCAG 2.2 SC 2.4.11 Focus Not Obscured (Minimum), SC 2.4.7 Focus Visible | Sticky headers and toasts must not cover the focused control. Visible focus ring on every control | Criterion names UNVERIFIED, read https://www.w3.org/TR/WCAG22/ before writing the test |
| Forms | WCAG 2.2 SC 3.3.1, 3.3.2, 3.3.7 Redundant Entry, 3.3.8 Accessible Authentication (Minimum) | Errors identified in text, labels always visible, do not ask for the same data twice in one flow, no cognitive test as the only login path (passkeys and password managers must work, paste allowed) | UNVERIFIED, read the criteria |
| Performance | Core Web Vitals (https://web.dev/articles/vitals) | Targets at the 75th percentile, mobile and desktop segmented: LCP within 2.5 seconds, INP 200 milliseconds or less. CLS 0.1 or less (read from the same page 2026-12-05) | LCP, INP and CLS VERIFIED from web.dev/articles/vitals (CLS on 2026-12-05) |
| Performance budgets | Part 4 §15 budgets stay the working limits | These are our own limits, not a standard | Own rule |
| RTL | Unicode Bidirectional Algorithm (UAX #9) and W3C Internationalization guidance for bidi | `dir` set on the root, logical CSS only, `bdi` or `dir=auto` around user-supplied strings, Latin names and numbers inside Arabic text checked, direction icons mirrored, others (play, check, clock) not mirrored | Names exist, details UNVERIFIED |
| Numerals | CLDR via ICU / `Intl` | One numbering system chosen by the user setting (Part 1 §5), formatted with `Intl.NumberFormat`, never string-replaced | UNVERIFIED for locale defaults, test per locale |
| Forms (patterns) | Own rules below | See 1.1 | Own rule |
| Empty states, onboarding | Own rules below | See 1.2 | Own rule |
| Security UX | OWASP ASVS authentication chapter | Generic login errors, no account enumeration, throttling visible as a neutral message | Chapter details UNVERIFIED |

### 1.1 Form and error patterns

1. Label above the field, always visible. Placeholder is an example, never the label.
2. Validate on blur and on submit, not on every keystroke. Never show an error before the user has left the field.
3. Error text: what is wrong and how to fix it, next to the field, linked by `aria-describedby`, and summarised in a list at the top on submit with links to the fields. Focus moves to the summary.
4. Keep what the user typed. Never clear a field on error, except passwords.
5. One primary button per form. Disabled buttons are avoided: let the user press and explain.
6. Required fields marked in words ("required" / "مطلوب"), not only with an asterisk.
7. Right input types and `autocomplete` values; paste always allowed, including passwords and codes.
8. Destructive actions: name the thing, say what is lost, use a verb on the button ("Archive site" / "أرشفة الموقع"), offer undo where the data model allows. This product does not delete data, so "archive" is the verb.
9. Long operations: show real progress, allow leaving the page, say where the result will appear.
10. Every error carries a request ID the user can copy.

### 1.2 Empty states and onboarding

1. An empty state has one sentence about the value, one primary action, one help link.
2. Onboarding is the shortest path to a first real result (verify a site, run an audit). No product tour that blocks the screen.
3. A checklist is allowed if every item is a real step the product needs, can be dismissed, and never uses a progress bar to pressure.
4. Never show fabricated sample data as if it were the user's.
5. Tips are shown once, dismiss is remembered, and none appear inside forms the user is filling.

### 1.3 Brand guardrails restated as test rules

No countdown timers, no "only N left", no confirm-shaming, no pre-ticked paid options, no hidden cancel, no fake social proof, no claims about results ("rank higher", "get cited") without a verified source in the repo. A copy lint can search for these phrases in both languages (list kept in the message catalog, Part 3 §14).

## 2. Core Web Vitals budgets

Targets (VERIFIED above): LCP within 2.5 s and INP at most 200 ms at the 75th percentile. CLS target to read before adoption. Measurement plan: lab check in CI on the built app for the marketing pages, field data only after real traffic exists (there is none now). Until then these are targets, not results. No performance claim goes into marketing copy before field data exists.

## 3. Fonts shortlist

Current choice in Part 1 §3.2: IBM Plex Sans Arabic for UI and body, Readex Pro for display, JetBrains Mono for code. Verification done on 2026-12-05 covers the license only. Arabic glyph coverage, Latin pairing and rendering quality still need a visual test, which is not done.

| Font | Role | License | Arabic | Checked from |
|---|---|---|---|---|
| IBM Plex Sans Arabic | UI, body | SIL Open Font License 1.1, copyright IBM, reserved name "Plex": VERIFIED | Arabic-script family by its name and Google Fonts listing: listing read, glyph coverage UNVERIFIED | https://github.com/google/fonts/blob/main/ofl/ibmplexsansarabic/OFL.txt and https://fonts.google.com/specimen/IBM%2BPlex%2BSans%2BArabic |
| Readex Pro | Display, headings | SIL Open Font License: VERIFIED (reserved name "RevReading Lexend") | Described by its repository as the world-script expansion of Lexend, designed with an Arabic type designer: read. Coverage of the exact glyphs we need UNVERIFIED | https://raw.githubusercontent.com/google/fonts/main/ofl/readexpro/OFL.txt and https://github.com/ThomasJockin/readexpro |
| JetBrains Mono | Code only | UNVERIFIED (not read) | Not needed (Latin code) | Read the license from the project's own page before use |
| Alternates to test only if Plex fails the visual test: Noto Sans Arabic, Cairo, Tajawal | Fallback candidates | UNVERIFIED for all three | UNVERIFIED | Read each family's OFL file in the google/fonts repository |

Self-hosting rules: ship the license text with the font files, keep reserved font names unmodified or rename the subset as the OFL requires (OFL reserved-name clause: read the exact clause in the license file before subsetting), subset to the scripts in use, `font-display: swap`, preload only the body weight, and a size-adjusted fallback stack to cut layout shift. Decision to confirm by Othman after a visual check: keep the two-font setup or use one family.

## 4. Native Arabic review checklist

Reviewer: a native Arabic writer, ideally one reader from the Gulf and one from outside it. Nothing in Arabic ships before this is done. Record the reviewer and date in the catalog entry.

1. Register: simple modern standard Arabic, no stiff legal tone in the UI, no slang. Same voice as the English: plain, direct, no hype.
2. Gender and address: one form for "you" chosen once and used everywhere. Avoid forms that assume the user's gender; prefer neutral phrasing or verbs that do not mark gender.
3. Terms: one Arabic term per product concept, kept in a glossary (site, audit, crawl, issue, score, workspace, credits, report). Technical words that people say in English (SEO, GEO, URL) are left in Latin script on purpose and listed in the glossary.
4. Numbers and dates: numerals follow the user's setting. Plural forms follow CLDR categories (Arabic has zero, one, two, few, many, other); each plural string is reviewed in all six forms.
5. Mixed direction: Latin domain names, URLs, code and numbers inside Arabic sentences display in the right order, punctuation does not jump to the wrong side, and quotation marks are correct.
6. Joining and shaping: no forced letter-spacing, no italics, no truncation that cuts a joined word badly, ellipsis position correct.
7. Length: Arabic strings often differ in length from English. Check buttons, tabs and table headers at the narrowest breakpoint.
8. Error and empty copy: reads as help and not blame, names the next step.
9. Dialect: UI is modern standard. Prompt sets for GEO support dialects as user data, not as UI text.
10. Legal and billing words (privacy, cancellation, refund, tax): reviewed with extra care, and legal text is separately reviewed by a qualified person (not decided here).
11. Screenshot review: reviewer sees each screen rendered, not only a spreadsheet of strings. This needs the real-browser check that Othman postponed.

## 5. Open items

- Visual font test not done. No browser run exists.
- JetBrains Mono, Noto Sans Arabic, Cairo and Tajawal licenses not read.
- WCAG 2.2 criteria other than 2.5.8, CLS threshold, UAX #9 details and OWASP ASVS chapter wording not read.
- No native reviewer is assigned. That is Othman's to arrange.
