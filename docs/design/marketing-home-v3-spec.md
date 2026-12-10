# Marketing home v3: final build spec

Status: approved by Othman on Dec 10, 2026 ("تمام ابدا التنفيذ"). Build starts after this docs PR merges.
Target path in repo (new file, no overwrite): `docs/design/marketing-home-v3-spec.md`. Mockups to add as new files under `docs/design/assets/marketing-home-v3/`: v3-en-page.png, v3-ar-page.png, v3-en-top.png, v3-ar-top.png.
Scope: `/en` and `/ar` home page, public header and footer, `/free-audit` handoff page. Not in scope: the signed-in app pages, except the theme toggle and dark tokens.

## 0. Rules (from the owner, all binding)
- Zero-delete: edit or add files only. No deletions, no overwrites of approved docs. Report at once if a deletion is not instantly recoverable.
- Free and open-source only. No paid libraries or services.
- No fake reviews, no fake logos, no invented numbers or product screens, no hype. Sample data is labelled "Example".
- Arabic-first copy quality, benefit-led, plain words. Copy comes from approved docs (plans, credits, pricing, legal). The owner reviews all Arabic and English copy before publish. Add every new Arabic string to `docs/reviews/arabic-review.csv`.
- Not a copy of another site: structure follows common SaaS practice, visuals and wording are Rasad's own.
- Signup is paused in production (LEGAL_PAGES_APPROVED not set). Every "Start free" or signup CTA must keep working as it does now (login route) and show the paused text honestly where relevant.
- Design tokens from v4 win over older repo colours. Primary button solid #635BFF with white text. Gradients are decoration only.
- English default, Arabic full RTL under `/ar`. Use logical CSS properties.

## 1. Page order (11 content sections, plus header and footer)
H. Header (white). Logo "رصد Rasad", nav Features / Free tools / AI apps (MCP) / Pricing, language switch, ☾ theme toggle, "Live demo" (outline), "Start free" (solid). Sticky, no shrink animation needed. Mobile: sheet menu, toggle first.
1. White hero with free audit. Chip, H1, one sentence, domain input + button, note, 5 free-tool cards. Entry and first value, no signup.
2. Dark radar section (directly below). Brand idea: Rasad watches Google and AI answers.
3. How it works. 3 steps from audit to tracking.
4. Sample report preview. A labelled example of the real audit result design.
5. Features ("Everything in one radar"). 3 cards, each with a small visual.
6. Use cases. 3 audience cards.
7. Stats strip. True numbers only.
8. Trust and method. Data collection, privacy, scoring method, AI data source.
9. Pricing. The approved plan cards plus monthly/annual switch.
10. FAQ. 6 to 8 accordion items.
11. Final CTA band. Domain input again.
F. Footer.

## 2. Design tokens
Existing v4 tokens win. Add or confirm (CSS variables; no hard-coded hex in components):
- Light: page #FFFFFF; hero band #F6F7FB; heading #0A2540; body #425466; muted #6B7C93; card border #E3E8EE; card shadow 0 10px 28px rgba(50,50,93,.10); primary #635BFF; accent mint #2DE2C0 (decoration, never text on white).
- Radar section (both themes): background radial-gradient(900px 620px at 72% 35%, #2A2475 0%, #0B1030 62%, #070A1F 100%); chip bg #1D1B5C, border #4A4F8A; rings 1px #3A3F85; text #FFFFFF, body #B4BCF0.
- Dark theme: page #070A1F; surface #0B1030; card #11163F; border #262B63; text #FFFFFF; body #B4BCF0; muted #8D96D8.
- Radius: 8px buttons and inputs; 12 to 16px cards. H1 52 to 62px desktop (scale down on mobile), letter-spacing -1.2 to -1.5px, line-height 1.1. Fonts: Plus Jakarta Sans (EN), Readex Pro (AR).
- Spacing: sections 64 to 80px vertical on desktop, 40px on mobile. Max content width 1312px (page width 1440 minus 64px padding each side).

## 3. Libraries and motion budget
Stack: Next.js, shadcn/ui, Motion (motiondivision/motion, MIT), Recharts, cmdk, Lucide (already approved Dec 7; pinned versions older than 14 days).
Add only:
- number-flow (barvian/number-flow, MIT): stats strip numbers, the price roll on the monthly/annual switch.
- 2 to 4 components cherry-picked and restyled from magicuidesign/magicui (MIT) or ibelick/motion-primitives (MIT): suggested border-beam on the hero input, text reveal for headlines, in-view stagger. Copy the component source, restyle with Rasad tokens, keep the licence header, list each source repo in the PR.
Do not use: lenis (smooth scroll, RTL and anchor risk), tsparticles, react-three-fiber, Lottie, Rive, GSAP (licence). react-bits (MIT + Commons Clause) and animate-ui (licence shown as "Other") only as inspiration unless the owner confirms licence terms.
Budget and guardrails:
- Extra client JS for the home page: target no more than about 30 KB gzipped over the current bundle. Measure before and after and report the numbers in the PR.
- The radar, number-flow and any scroll animation load lazily (dynamic import, in-view). Server-render a static first frame. No animation blocks LCP.
- `prefers-reduced-motion`: static radar, no sweeps, no count-up.
- No layout shift (CLS under 0.1). Animations use transform and opacity only.
- RTL: don't flip animations by hand. Use logical layout so the radar block and chips mirror. Test radar, number-flow and the input beam in Arabic before relying on them.

## 4. Dark mode
- Toggle: ☾/☀ icon button (Lucide Moon/Sun), `aria-label` and `aria-pressed`, in the header between the language switch and "Live demo". Also in the signed-in app header (same component). Mobile menu: first item.
- States: System (default), Light, Dark. Click opens a small menu or cycles. The default is System, falling back to Light when the browser reports no preference.
- Persistence: cookie `theme` (one year) with a localStorage mirror. A tiny inline script in `<head>` sets `data-theme` before first paint, so there is no white flash. Same value for the marketing site and the app.
- Implementation: CSS variables on `:root[data-theme="dark"]`, shadcn/Tailwind dark variant bound to the same attribute.
- The radar section looks the same in both themes. Everything else switches.
- Check AA contrast for all text, badges and chart colours in both themes, EN and AR. Check pricing cards, FAQ, sample report, and the audit results page. Anything unreadable blocks the merge.

## 5. Home input to /free-audit handoff
- `DomainInput` (hero and final CTA) normalizes the entry (accepts "example.com" or a full URL, strips protocol, path and query, lowercases, rejects invalid hosts with an inline message) and navigates to `/{locale}/free-audit?domain=example.com`. No audit runs on the home page.
- `/free-audit`: prefilled field, "Run free audit" button, Cloudflare Turnstile and rate limits (per IP and per domain), results using the existing audit engine and the results design from #208, then a CTA to sign up to save and track. The page is indexable (title, description, canonical, hreflang EN/AR). Result URLs with a domain parameter are `noindex`.
- If the public free audit engine is not ready (queue item US-1.5), `/free-audit` shows the form and, on submit, sends the visitor to login (domain kept in the query) with the honest paused-signup text where signup is paused. No dead buttons.
- Do not store or log the domain beyond what the privacy page states.
- Free-tool cards: link to a tool page if it exists, otherwise to `/free-audit` or login. No card may link to a 404.

## 6. Section specs and acceptance criteria
Copy for each section is a draft in the mockups (combo-en/ar) and must be rewritten from the approved docs and reviewed by the owner. Where this spec gives sample copy it is a placeholder.

H. Header. Accept: sticky, keyboard reachable, language switch keeps the current page, toggle works and persists, RTL mirrors, mobile sheet works, no layout jump on scroll.

1. White hero. Content: chip "Free tools. No sign-up needed.", H1 "Run a free website audit" (AR: افحص موقعك مجانا), one-sentence subtitle, domain input and button, note "No card. 1 site free, no time limit." (must match the approved free-plan facts), 5 tool cards (Site audit, AI visibility check, Keyword ideas, Rank tracker, Schema builder) with Free or Free trial badges that match what really exists. Accept: input validates, submit goes to /free-audit with the domain, enter key works, focus ring visible, cards link correctly, the five cards only name tools that exist or are clearly scheduled (otherwise reduce the row), no CLS, LCP element is static text or SVG.

2. Dark radar section. Content: chip, H1 "Your radar for Google and AI answers" (gradient on the second half), subtitle, Start free and Live demo buttons, radar SVG with 3 rings, a sweep, 3 example chips (a Jeddah query, a keyword rank, an AI mention), labelled "Example". Accept: static server-rendered first frame, sweep lazy-loaded, reduced-motion shows no sweep, chips mirror in RTL, looks identical in light and dark theme, no more than the JS budget.

3. How it works. Three steps: Enter your domain; Get your score and fixes; Track positions and AI mentions. Each has an icon (Lucide) and one line. Accept: 3 columns desktop, stacked mobile, copy matches what the product does today (no step that doesn't exist).

4. Sample report preview. A static, clearly labelled "Example report": health ring, severity tiles, "fix these first" list, AI-visibility line, built from the real results components in #208 with sample data, not a screenshot of invented data. Accept: label "Example" visible, no claim of real results, works in both themes, a CTA "Run it on your site" scrolls or links to the input.

5. Features ("Everything in one radar"). Three cards: Rank tracking, AI search visibility, Google Maps (include only what the product ships or the plan docs list; mark upcoming items as such or leave them out). Each has a small Recharts sparkline or static SVG with sample data. Accept: cards equal height, charts accessible (aria-hidden or text summary), sample data labelled.

6. Use cases. Three cards: business owner, agency, local business in the Arabic and Gulf market. One line of benefit each plus a link to the relevant plan. Accept: no claims of results, wording reviewed.

7. Stats strip. Only true, verifiable numbers from the product or the approved plan docs (for example the number of tools actually shipped, languages supported, the free plan's limits). The mockup's "20+ tools", "Daily" and "$0" are placeholders: the builder verifies each against docs and the code before use. number-flow animates once, in view. Accept: every figure has a source in the repo docs (list them in the PR), reduced-motion shows the final value immediately.

8. Trust and method. Four short blocks: how data is collected (link to /crawler), privacy and terms (links to existing pages), how the score is calculated (short plain explanation linking to docs if available), where AI visibility data comes from (official AI provider APIs, per the plan docs). No badges, no certification claims, no logos. Accept: every claim matches existing docs and the legal pages; links resolve; owner reviews wording.

9. Pricing. Reuse the approved plan cards component (#201: every feature with ✓/✗, bold cards, prices by country group) and add a monthly/annual switch with number-flow. Mockup prices ($29/$79/$199) are placeholders: use the approved plans and prices only. Accept: the numbers match the pricing docs and the pricing page, the switch state is keyboard accessible, annual is shown only if the pricing docs define an annual price (otherwise omit the switch and report to the owner).

10. FAQ. 6 to 8 items in an accessible accordion (shadcn Accordion; `FAQPage` structured data only for visible answers): free plan limits, how credits work, which AI engines, Arabic support, data and privacy, cancelling, what happens when signup is paused if relevant. Answers copied from approved docs. Accept: one open at a time or independent, keyboard and screen-reader friendly, RTL correct.

11. Final CTA band. Short heading, the same domain input component, the "No card" note. Accept: same behaviour as the hero input; one input component with two placements.

F. Footer. Columns: product, free tools, pricing, resources (if pages exist), legal (/terms /privacy /contact /crawler), language, theme. Accept: all links resolve, no dead placeholders, matches both themes.

## 7. Global acceptance (PR gate)
- Visual match to the v3 mockups at 1440, 768 and 390 widths. Screenshots attached, EN and AR, light and dark.
- Lighthouse on the home page: performance at least 90 and accessibility at least 90 (report actual numbers; flag if below).
- No console errors; no hydration warnings; CLS under 0.1.
- `prefers-reduced-motion`, keyboard focus, and screen-reader labels verified for the input, buttons, toggle, accordion and cards.
- RTL pass on header, input and button order, cards, pricing, FAQ, footer.
- Diff contains zero deletions. New Arabic strings are in the review CSV. A JS-weight report (before and after) is in the PR description. Source repos and licences of any copied components are listed in the PR.
- Owner reviews copy and the preview before the PR is merged to production use.

## 8. Build order (suggested)
1. Tokens + theme toggle + dark tokens. 2. Header and footer. 3. DomainInput, /free-audit handoff and page shell. 4. Hero and tool cards. 5. Radar section. 6. Pricing entry and FAQ. 7. How it works, sample report, features, use cases, trust, stats, final CTA. 8. Polish, performance, RTL and dark-mode pass.
Effort estimate: about 6 to 8 working days (the earlier 5 to 6 days was for 5 sections; the added sections, dark mode and /free-audit page add the rest). One slice per PR is fine.
