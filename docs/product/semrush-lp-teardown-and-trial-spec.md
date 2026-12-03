# Semrush Free-Trial Landing Page — Teardown + Rasad Free-Trial Spec
Draft 2026-12-03 (Othman t568u). Source read: `https://www.semrush.com/lp/product-free-trial/en/` (clean URL, no tracking params) via WebFetch + `curl` of the HTML (HTTP 200, ~190 KB) and its base stylesheet, at about 13:45 Asia/Riyadh time. **Limits:** I had no browser, so I could not see the rendered page, its images/video, the layout or the computed colors. Everything about layout and visuals beyond the text order is **TO VERIFY with a screenshot**. "Inspired, not copied": no Semrush logo, trademarks, text, illustrations or layouts are reused. Our name, copy and art stay our own.

## Part A — Teardown (what I could actually read)

### A.1 Section order (from the HTML text, top to bottom)
1. Header with a "Try free for 7 days" CTA (appears twice in the header markup, probably desktop + mobile variants: TO VERIFY).
2. **Hero:** H1 "Win online visibility with Semrush"; subhead "Capture visibility across Google and AI — all with one platform built for today's search."; CTA "Try free for 7 days"; supporting line "Unlimited access to the Semrush tools that fit your goals"; a `<video>` element (content not seen); a short social-proof line ("… marketers already use Semrush" with a user count).
3. **Solutions grid:** heading "Solutions to make your brand seen, trusted, and unstoppable"; 8 cards (Semrush One, SEO, AI Visibility, Traffic & Market, Local, Advertising, AI PR, Social). Each card has 3 benefit bullets and its own CTA ("Try for free", or "Start now" on AI Visibility).
4. **Trust stats band:** "Marketers all over the world trust Semrush" + 3 big-number stats (user count, Fortune 500 share, awards count). These are Semrush's own claims, and we don't reuse them.
5. **Testimonials:** "Don't just take our word for it". Two quotes, each with named person, title and company, and 2–3 percentage results per quote, focused on AI visibility and LLM referrals.
6. **Final CTA band:** "Grow your online visibility today" + "Try … free for 7 days. Cancel anytime." + CTA.
7. **Awards/badges row** (#1 SEO tool, #1 AEO tool, competitive intelligence, "Best Software Products 2026" style badges).
8. **Minimal footer:** copyright, Legal Info, Privacy Policy, "Do not sell my personal info" (CCPA-style link).
Observations: no top navigation menu was visible in the text, which suggests a distraction-free LP (TO VERIFY). No pricing on the page. No form on the page: the CTAs probably lead to a separate sign-up/checkout flow, and whether a card is needed is not stated on the page (TO VERIFY by following the CTA).

### A.2 CTA patterns
- One repeated primary action ("Try free for 7 days") in the header, hero and final band, plus per-product CTAs in the grid.
- The trial length sits inside the CTA label, which sets expectations up front.
- Risk reducer near the final CTA: "Cancel anytime".
- Product-specific CTAs let users self-select a toolkit before sign-up.

### A.3 Social proof & trust cues
Big-number stats, named testimonials with results, award badges, AI-search messaging ("Google and AI", "AEO"), and a privacy opt-out link in the footer. **Rasad rule:** use only real, verifiable proof. Until we have it, use the empty `<Proof>` block (Part 3 §12.0) and methodology/transparency cues instead.

### A.4 UX patterns worth adopting (in our own words and design)
Distraction-free LP; trial length + "cancel anytime" next to the CTA; self-selection by goal (our version: "What do you want to see first? Google / Maps / AI answers"); outcome-based bullets (3 per card); repeating the primary CTA after each persuasive block; a short final CTA band.

### A.5 Visible palette & typography (only what I read)
- Hex values found in the shared **base stylesheet** (`/__static__/webpack/base…css`, which may cover only generic UI such as the outdated-browser banner, not the LP's visible palette): `#FF7F00` (orange), `#006DCA` / `#2B94E1` / `#0071BC` / `#2BAFEB` (blues), `#4FAE33` / `#1D9C00` / `#88D671` (greens), `#ED2D2D` (red), neutrals `#111317`, `#F6F7F8`, `#E0E1E9`, `#DCDCDC`, `#ADADAD`, `#757575`. **The LP's actual rendered colors are TO VERIFY** (the page is likely built with Builder.io, with styles injected at runtime).
- Fonts referenced: Google Fonts **Inter** and **Ubuntu**, plus self-hosted **"Lazzer"** and **"Factor A"** font CSS files (names read from `<link>` tags). The look is probably a geometric/grotesque display face with Inter for UI (TO VERIFY visually). **We do not use these proprietary fonts.** Ours stay IBM Plex Sans Arabic / Readex Pro (Part 1 §3.2).

## Part B — Rasad design-token update: "Signal" theme (conversion-focused, Semrush-like feel, our own identity)
Intent: warm orange action color + clean white/near-black neutrals + dense, calm data UI. Aurora (violet/aqua/coral) from Part 1 stays as the **secondary/GEO accent** (AI-visibility features, hero radar, celebrations). Part 1 is unchanged. This is a new theme file `packages/ui/tokens/themes/signal.json`, proposed as the **default** product theme (TO DECIDE by Othman). Contrast ratios below were computed with the WCAG relative-luminance formula. CI contrast gate G8 must re-verify them.

| Token | Light | Dark | Use | Contrast (computed) |
|---|---|---|---|---|
| `--bg` | #FFFFFF | #0F1115 | page | — |
| `--surface-1` | #F7F8FA | #171A21 | cards | — |
| `--surface-2` | #EEF0F4 | #1E222B | wells, table headers | — |
| `--border` | #E3E6EC | #2A2F3A | dividers | non-text |
| `--text` | #15171C | #F2F4F7 | body | 17.9:1 / 17.2:1 |
| `--text-muted` | #5A6070 | #A3AAB8 | secondary text | 6.3:1 on white, 5.9:1 on #F7F8FA / 8.1:1 on bg, 7.5:1 on surface |
| `--action` (Ember) | #C2410C | #FF8A3D | primary CTA background | white on #C2410C 5.2:1 · #15171C on #FF8A3D 7.7:1 |
| `--action-hover` | #B93D0A | #FF7A2E | hover | white 5.6:1 · #15171C 6.9:1 |
| `--action-text` | #FFFFFF | #15171C | text on action | as above |
| `--action-subtle` | #FFF4EC | #2A1A10 | chips/highlights | #B93D0A on #FFF4EC 5.2:1 |
| `--link` | #1F6FEB | #5B9DFF | links, focus ring | 4.6:1 on white / 6.9:1 on bg |
| `--geo` (Aurora violet, from Part 1) | #5B3FE0 | #7C5CFF | AI-visibility accents | 6.5:1 on white / 4.35:1 on dark bg (**large text/UI only in dark**) |
| semantic success/warning/danger/info | Part 1 values | Part 1 values | — | gate G8 decides; adjust if any fail |

Rules: Ember is used only for the single primary action per screen and key highlights (Von Restorff, Part 1 §2). The Aurora gradient is kept for GEO/AI moments and the hero radar. Data UI: compact density default on tables (`settings.density`), 13–14 px table text (tokenized, TO DECIDE), tabular numerals, zebra-free rows with hover highlight, sticky headers. Logo: our own wordmark «رصد / Rasad». The Ember dot in the logo is optional (TO DECIDE).

## Part C — Rasad Free-Trial spec (P1, after T0.11; not blocking P0)
**Business context:** pre-launch, informational, no payments live. **Decision/recommendation: no card required by default** (`trial.requireCard=false`). Reasons: lowest friction, no payments stack needed yet, and better for trust in new markets. It can be revisited when billing ships, and card-required stays possible later via hosted checkout only. Credits during the trial are **display-only from the API**, and their accounting follows ADR-005 (untouched).

### C.1 Config (all values decide-later; none invented)
```ts
// packages/config/trial.ts (values TO DECIDE by Othman)
export const trialConfig = {
  enabled: boolean,
  lengthDays: TO_DECIDE,
  requireCard: false,                // recommendation
  includedCredits: TO_DECIDE,        // granted per ADR-005 rules, displayed from API
  limits: { sites: TO_DECIDE, members: TO_DECIDE, auditPagesPerRun: TO_DECIDE, geoPromptsPerRun: TO_DECIDE, geoRunsPerDay: TO_DECIDE },
  featuresIncluded: ['audit','geoReadiness','gsc','geoVisibilityByok', /* TO DECIDE */],
  oneTrialPer: { email: true, workspaceDomain: true, deviceFingerprint: 'TO_DECIDE (privacy review)', ipWindowHours: TO_DECIDE },
  reminders: { daysBeforeEnd: [TO_DECIDE] },
  graceDays: TO_DECIDE,              // read-only access after end; data kept (zero-delete)
};
```

### C.2 Landing page `/{locale}/free-trial` (T-Marketing, distraction-free: logo + language switcher + Log in only)

| # | Section | EN | AR |
|---|---|---|---|
| 1 | Hero H1 | See how Google and AI see your business. | اعرف كيف يراك جوجل والذكاء الاصطناعي. |
| | Subhead | Audit your site, check your AI readiness and track your visibility — free for {days} days. | افحص موقعك، وتحقّق من جاهزيته للذكاء الاصطناعي، وتابع ظهورك، مجاناً لمدة {days} يوماً. |
| | Primary CTA (Ember) | Start your free trial | ابدأ تجربتك المجانية |
| | Risk reducers under CTA | No card needed · Cancel anytime · Arabic and English | دون بطاقة · ألغِ متى شئت · بالعربية والإنجليزية |
| | Visual | radar animation (Aurora) revealing labelled blips: Google, Maps, AI answers | — |
| 2 | "What do you want to see first?" (self-selection, sets onboarding default) | Google rankings · Maps · AI answers · Site health | ترتيبك في جوجل · الخرائط · إجابات الذكاء الاصطناعي · صحة الموقع |
| 3 | What you get in the trial (4 cards, 3 bullets each) | Site audit & GEO readiness · AI visibility (bring your own AI key) · Search Console insights · Bilingual reports | فحص الموقع والجاهزية للذكاء الاصطناعي · الظهور في الذكاء الاصطناعي (بمفتاحك الخاص) · رؤى Search Console · تقارير ثنائية اللغة |
| 4 | How it works (3 steps) | Add your site → Get your first insight in minutes → Fix the next best thing | أضِف موقعك ← احصل على أول نتيجة خلال دقائق ← أصلح الخطوة الأهم |
| 5 | Honesty band | We show how we measure. AI answers vary, so we run them more than once. | نوضّح طريقة القياس. إجابات الذكاء الاصطناعي تتغيّر، لذلك نعيد التشغيل أكثر من مرة. |
| 6 | Proof | `<Proof>` empty until real testimonials/stats exist | — |
| 7 | FAQ | What happens when the trial ends? · Do I need a card? · Is my data private? · Which AI engines? | ماذا يحدث بعد انتهاء التجربة؟ · هل أحتاج بطاقة؟ · هل بياناتي خاصة؟ · ما محركات الذكاء الاصطناعي المدعومة؟ |
| 8 | Final CTA band | Ready to be found? Start free. | مستعد لتكون في الواجهة؟ ابدأ مجاناً. |
| 9 | Footer | Terms · Privacy · Cookies · Status | الشروط · الخصوصية · ملفات تعريف الارتباط · الحالة |

SEO: `noindex` optional for paid-campaign variants (TO DECIDE), canonical to `/free-trial`, hreflang ar/en.

### C.3 Sign-up → first value flow (target < 3 minutes, measured)
1. CTA → sign-up (Part 2 §10.1) with `?trial=1&goal={choice}`. Name, email, password, terms. Marketing opt-in is unticked. A PDPL/GDPR consent notice links the privacy policy (Arabic first in KSA).
2. Verify email (§10.3). The trial starts at verification (`trial.startedAt`), not at sign-up.
3. Onboarding (§10.6) + security step (Owners, §10.15) + add site (URL prefilled if entered on the LP).
4. First insight: GEO readiness check + quick audit sample run immediately (limits from config). Then the Today page shows the Next best action plus the trial banner.
5. Optional: connect GSC; add a BYOK AI key to run the first AI-visibility prompts (Wave 1 engines).

### C.4 In-app trial UI
- **Trial banner** (top, `--action-subtle`): "Free trial: {daysLeft, plural, …} left" + "See plans" (secondary). Not a countdown timer, no red until the last day, and dismissible per session.
- **Trial meter** in the credits popover: trial credits used/remaining **as returned by the API**.
- **Upgrade prompts:** contextual only, when a limit is hit (`limited` state) or at value moments (after the first report). Max one prompt per session (TO DECIDE), never modal on login, always with "Not now".
- **Trial ended:** read-only mode (view data, export, no new runs) + "Choose a plan" + "Talk to us". Data is never deleted at expiry (zero-delete; retention per policy).

### C.5 Trial emails (AR/EN; ICU plurals; transactional vs marketing distinction per law)

| Key | Trigger | EN subject | AR subject |
|---|---|---|---|
| email.trialWelcome | trial start | Your free trial has started | بدأت تجربتك المجانية |
| email.trialMidpoint | config | Halfway through your trial: here's what we found | منتصف التجربة: إليك ما وجدناه |
| email.trialEndingSoon | `daysBeforeEnd` | Your trial ends in {days, plural, …} | تنتهي تجربتك خلال {days} يوم |
| email.trialEnded | end | Your trial has ended. Your data is safe | انتهت تجربتك، وبياناتك محفوظة |
| email.trialWinback | config (marketing, opt-in only) | Ready to pick up where you left off? | مستعد لتكمل من حيث توقفت؟ |

Body content: one real insight from their data (never invented), the next best action, and one CTA.

### C.6 Abuse prevention
One trial per verified email and per company domain (free-mail domains excluded from the domain rule). Disposable-email blocklist (open list source + licence TO VERIFY). Per-IP sign-up velocity limits and an optional CAPTCHA after a threshold (provider TO VERIFY; privacy notice). Device signals only after privacy review (PDPL/GDPR: legitimate interest assessment, TO VERIFY). Trial runs capped by config. BYOK keys are never shared across accounts. Admin view of flagged trials with reasons. All decisions are logged in the audit log.

### C.7 Analytics funnel (product analytics after consent where required)
`trial_lp_viewed{variant,goal?}` → `trial_cta_clicked{position}` → `signup_submitted{trial:true}` → `verify_succeeded` → `trial_started` → `onboarding_completed` → `first_insight_shown{type,duration_bucket}` → `gsc_connected` / `byok_key_added` → `trial_limit_hit{limit}` → `upgrade_prompt_shown{context}` → `upgrade_clicked` → (billing later) `checkout_started` → `subscription_activated`. Also `trial_ended{converted:boolean}`. Metric definitions: value-add-differentiation.md §6. Targets TO DECIDE after a baseline.

### C.8 KSA/PDPL consent & legal (TO VERIFY with counsel)
Privacy notice in Arabic at collection, with a purpose statement for trial data; separate opt-in for marketing emails (unticked); cookie consent banner (Part 2 §10.14.4); data-subject rights links; cross-border processing disclosure for providers (e.g. LLM APIs via BYOK); trial terms page (length, what happens at end, no auto-charge since no card).

### C.9 Payments boundary
No payment in the trial flow. When billing ships: hosted checkout only (payments-architecture.md), conversion via plan selection → provider checkout → webhook. Trial credits and conversions are handled by ADR-005 rules (not defined here).


> Identity tie-in (2026-12-03): the Signal theme (Ember action) is combined with direction A "Night Observatory" in `signature-visual-identity-spec.md`, which overrides any template-like layout on `/free-trial` (asymmetric hero + Living Sky, scroll scenes, no 3-card/logo-strip pattern).

---
## Part D — Updates 2026-12-03 (Othman t571u)
### D.1 Colors
The "Signal" theme in Part B is **superseded** by palette v2 (`signature-visual-identity-spec.md` §12, `color-tokens.css`): mist gradient, ink pill primary CTA, lilac/violet accent, mint/blue data. Ember is demoted to `--accent-warm` (attention chips only). Every `Primary CTA (Ember)` in C.2 now reads **Primary CTA (ink pill)**. The `/free-trial` hero uses the dark Night scene; the sections below the fold use the light mist.

### D.2 Trial: 7 days (decided by Othman); other defaults PROPOSED and adjustable in admin config
```ts
// packages/config/trial.ts — lengthDays DECIDED; everything else PROPOSED (admin-editable, versioned, audited)
export const trialConfig = {
  enabled: true,
  lengthDays: 7,                       // DECIDED (Othman, 2026-12-03)
  requireCard: false,                  // PROPOSED (unchanged recommendation)
  includedCredits: 'derived',          // PROPOSED: grant = cost of the included actions below, priced from the price catalog; amount/display from API (ADR-005, untouched)
  limits: {
    sites: 1,                          // PROPOSED: one site = focus on first value; agencies ask for +2 via in-app request (sales-assist)
    members: 3,                        // PROPOSED: lets the owner try collaboration without a team-wide rollout
    auditPagesPerRun: 500,             // PROPOSED: covers most SMB sites; cost per page TO VERIFY from crawl benchmarks
    fullAuditsPerTrial: 2,             // PROPOSED: a baseline plus a re-audit after fixes = "aha" (before/after)
    geoPromptsPerRun: 10,              // PROPOSED: enough to show visibility across intents
    geoEnginesPlatformRun: ['gemini'], // PROPOSED: only where the provider's ToS allows platform runs (mcp §7); other engines via BYOK
    geoRunsPerDay: 1,                  // PROPOSED: 7 daily snapshots give a trend line by the end of the trial
    aiAssistRunsPerDay: 20,            // PROPOSED: briefs/explanations; unit cost TO VERIFY
    reportsExport: 3,                  // PROPOSED: the trial deliverable a user can share with a boss or client
  },
  oneTrialPer: { email: true, workspaceDomain: true, deviceFingerprint: false /* PROPOSED off until privacy review */, ipWindowHours: 24 /* PROPOSED soft signal only */ },
  reminders: { daysBeforeEnd: [3, 1, 0] },  // PROPOSED: day 4, 6 and 7 of 7
  graceDays: 7,                        // PROPOSED: read-only access after the end; data kept (zero-delete)
};
```
Rationale: the defaults are sized for one complete loop (audit → fix → re-audit → GEO trend → shareable report) inside 7 days. All unit costs (crawl/page, LLM tokens per GEO prompt) are **TO VERIFY** with benchmarks before launch. Super-Admin changes these values in "Plans & trial config" (dashboard-and-admin-control-spec.md §B.3), with every change audited and versioned. Existing trials keep the config version they started with.
