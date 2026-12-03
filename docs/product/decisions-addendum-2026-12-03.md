# Decisions addendum — 2026-12-03 (Othman t571u)
Extends `decisions-2026-12-03.md`. Where they conflict, this addendum wins. Nothing here touches the ledger, ADR-004, ADR-005 or T0.3.

| # | Topic | Decision | Status | Rationale (1 line) | Where |
|---|---|---|---|---|---|
| A1 | T-DOCS | **Approved to start** (docs-only commit) | DECIDED (Othman) | Docs must be in the repo before any build task | instinct-next-prompt.md |
| A2 | Frontend ADRs | Keep **Next.js App Router, Tailwind v4 + React Aria Components, Motion, next-intl** as recommended | RECOMMENDED. Final ADR approval is Othman's before T0.10.1 | Best RTL/a11y/i18n fit with the least custom code | tech-stack-decision.md |
| A3 | MFA | Unchanged: P0, TOTP + recovery codes + passkeys, mandatory for Owner/Admin/staff | DECIDED (earlier) | Already decided; no change requested | security §17 |
| A4 | Payments | **Primary Paddle (MoR) for global buyers; secondary Tap (KSA PSP) for Saudi buyers (mada/Apple Pay, SAR)**, behind one `PaymentProvider` interface + router. Alternates: Lemon Squeezy (MoR), Moyasar (PSP). Not now: Stripe (no KSA entity), separate PayPal, HyperPay | RECOMMENDED (Othman asked us to choose; contracts TO VERIFY) | The MoR covers global tax and the easiest checkout; a local PSP gives cheaper mada/SAR settlement | payments §11 |
| A5 | Free AI/data providers | Integrate all free/freemium providers as **adapters in a registry**, with ToS review gate, task routing, quota limiter, health probes. Spec only: no sign-ups/installs; Othman creates keys via vault | DECIDED (Othman); quotas/ToS TO VERIFY | Maximum free coverage without ToS or vendor lock-in risk | mcp §7, BP T1.F* |
| A6 | Name | **Keep Rasad / رصد**. Domains available: rasad.io, getrasad.com, tryrasad.com (read-only check, nothing bought) | DECIDED (earlier) + domain proposal TO DECIDE | Best meaning/identity fit and usable domains | naming-options.md |
| A7 | Theme | **App LIGHT; marketing has a DARK Night Observatory hero** that flows into the light mist | DECIDED (Othman) | Light is better for data work; dark gives the marketing site its signature | ID §12 |
| A8 | Trial | **7 days** (Othman). Other limits PROPOSED and admin-adjustable (1 site, 3 members, 2 audits × 500 pages, 10 GEO prompts × 1/day on Gemini where ToS allow, 20 AI assists/day, 3 exports, reminders D-3/D-1/D-0, 7 grace days, no card) | lengthDays DECIDED; rest PROPOSED | Sized for one full loop: audit → fix → re-audit → GEO trend → report | TRIAL Part D |
| A9 | Colors | Palette v2: mist gradient, ink pill CTA, lilac/violet accent, mint/blue data. Similar family to the reference, **own hexes**, AA verified. **Ember demoted** to a warm accent | DECIDED direction (Othman: «قريبة منه مش زيه بالظبط») | Keeps the feel he likes without copying | color-tokens.css, ID §12, TRIAL D.1 |
| A10 | Dashboards | Full customer dashboard + Super-Admin back office with RBAC, 4-eyes, audit, impersonation safeguards | DECIDED scope; P1/P2 | "Control everything" without weakening security | dashboard-and-admin-control-spec.md |
| A11 | Global access | Locale prefixes, detection (cookie/user → URL → Accept-Language → geo tie-break), instant switcher that keeps page + state, hreflang, RTL flip, currency independent of language | DECIDED | Anyone, anywhere lands in their language, and SEO stays correct | GLB §9, COPY §11, BP T0.I*/T1.I* |

Open: payment contract terms (Paddle KSA onboarding, Tap current rates, ZATCA treatment of MoR sales); trademark clearance; primary domain choice.
