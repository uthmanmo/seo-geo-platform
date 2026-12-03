# Product Requirements Document (PRD) — Rasad (working name)
Draft v1, 2026-12-03. Pre-build document. Companion to docs/00-master.md (Blueprint) and docs/p0-spec.md (authoritative for P0 tasks). On conflict, Blueprint/P0 spec win and this PRD is updated.
Out of scope of this document: credits ledger math (ADR-005) and RLS design (ADR-004) — referenced, not defined.

## 1. Problem & vision
Businesses and agencies, especially in Arabic-speaking markets, cannot easily see how they appear in Google, Google Maps **and** AI answer engines (ChatGPT, Gemini, Perplexity, AI Overviews), and do not know what to fix first. Global tools are English-first, expensive for small teams, and do not handle Arabic spelling variants, dialects or RTL reporting well (hypothesis to validate).
Vision: the radar for being found — clear status, honest measurement, and the next best action, Arabic-first and global.

## 2. Goals / non-goals
Goals: (G1) first useful insight < 3 min from sign-up; (G2) honest GEO measurement with disclosed variance; (G3) Arabic-native quality; (G4) zero-budget start via own crawler, GSC and BYOK; (G5) agency-ready reporting.
Non-goals (v1): building our own web-scale link index; auto-publishing content/posts/reviews; traffic estimates without a credible data source; ad campaign management.

## 3. Personas (hypotheses; validate with ≥ interviews before P3 — number TO DECIDE)

| ID | Persona | Context | Jobs to be done | Pains |
|---|---|---|---|---|
| P-OWN | Noura, SMB owner (Riyadh) | runs a clinic/store site, no SEO staff | "Am I visible? what should I fix this week?" | jargon, cost, English-only tools |
| P-MKT | Khalid, in-house marketer (Dubai) | manages AR+EN sites | track rankings, AI visibility, report to boss | stitching tools, Arabic keyword chaos |
| P-AGY | Lina, agency lead (Cairo/Riyadh) | 10–50 clients | white-label reports, efficient audits, prove value | time spent on reports, client churn |
| P-FRE | Omar, freelancer SEO | few clients, price-sensitive | quick audits, BYOK to control cost | subscription cost |
| P-DEV | Sara, developer | fixes technical issues | exact URLs, how-to-fix, API/MCP access in her AI tools | vague recommendations |
| P-GLB | Alex, global marketer | English, interested in GEO | AI visibility tracking with honest method | black-box scores |
| P-ADM | Internal staff/admin | operations | jobs, users, flags, audit log | unsafe tools |

## 4. Modules, user stories & acceptance criteria
Format: **US-id** As {persona}, I want …, so that … → **AC** (Given/When/Then, testable).

### M0 Account, auth & workspace (P0)
- **US-0.1** As P-OWN I want to sign up with email/password so I can start. AC: valid form → account created, verification email written (FileEmailProvider in P0), user sees Verify screen; existing email → same screen + "already have account" email (no enumeration); password policy per p0-spec; all strings from catalog AR/EN.
- **US-0.2** Verify email. AC: valid token → verified + onboarding; expired → resend offered; reused → "already verified"; token single-use, expiry per p0-spec.
- **US-0.3** Log in / out. AC: correct creds → session cookie (HttpOnly, Secure, SameSite) → Today; wrong → generic error; lockout after N attempts (per spec) + alert email; `returnTo` only same-origin.
- **US-0.4** Reset password. AC: request always returns neutral message; token expiry; success revokes other sessions when ticked.
- **US-0.5** MFA (P0, decided 2026-12-03). AC: TOTP enrol with QR + manual key; passkey (WebAuthn) enrol/sign-in; recovery codes shown once; challenge at login; mandatory for Owner/Admin/staff — sensitive actions blocked until enrolled; cannot disable when mandatory; emails on every MFA change (Part 2 §10.15).
- **US-0.6** Create workspace (onboarding). AC: name 2–60 chars (TO VERIFY), market, language; creator = Owner; Done screen within 3 steps; time-to-Today measured.
- **US-0.7** Invite members & roles. AC: invite emails; accept flow handles signed-out, mismatch, expired; cannot remove last Owner; role permissions enforced server-side (ADR-004).
- **US-0.8** Sessions. AC: list sessions with device + approx location + last active; revoke one/all-others; revoked session rejected on next request.
- **US-0.9** Language/region/theme. AC: switch AR/EN without reload; `dir` flips; numerals setting applies to formatted numbers; theme persists; reduced motion respected.
- **US-0.10** Sites (placeholder). AC: add/rename/archive/restore site; URL validation incl. IDN; plan limit message from config.
- **US-0.11** Credits display. AC: TopBar meter and Credits page show balance + activity **as returned by API**; low/zero states; no client-side computation of balances.
- **US-0.12** Admin jobs. AC: staff-only; filter; retry/cancel with reason → audit log; payload redacted.
- **US-0.13** System pages. AC: 404/500/offline/429/403/maintenance render in both locales with reference ID.

### M1 Site audit & GEO readiness (P1)
- **US-1.1** Start audit with cost preview. AC: shows estimated pages + credits before start; job created; progress shows real counts; cancellable.
- **US-1.2** See issues by severity with how-to-fix (AR/EN) and affected URLs. AC: every issue type has docs; CSV export; "ignore" with reason.
- **US-1.3** GEO readiness checks (AI crawler access, llms.txt, schema/entity, chunkability heuristics). AC: each check returns pass/warn/fail + why + fix snippet; methodology link.
- **US-1.4** Scheduled audits + "what changed" diff. AC: diff lists new/fixed issues.
- **US-1.5** Free AI readiness tool (public). AC: no sign-up for first result; rate-limited; SSRF-safe.

### M2 Search Console & rankings basics (P2)
- **US-2.1** Connect GSC via OAuth read-only. AC: scopes explained; property selection; disconnect.
- **US-2.2** Performance by query/page/country/device with Arabic variant grouping. AC: totals equal GSC API totals for same filters (tolerance documented).
- **US-2.3** Average-position tracking from GSC labelled "GSC average". AC: never mixed with SERP snapshots without label.

### M3 GEO visibility (P3, BYOK)
- **US-3.1** Add BYOK keys. AC: key validated, encrypted, never shown again; per-key spend cap.
- **US-3.2** Create prompt sets (AR dialects + EN, markets). AC: import CSV; suggestions from GSC queries.
- **US-3.3** Run prompts N times per engine. AC: cost preview; results store answer, mentions, citations, model, timestamp; variance shown.
- **US-3.4** Dashboard: mention rate, share of AI voice, citation rate, sentiment by engine over time. AC: formulas match Methodology page; run counts visible.
- **US-3.5** Answer viewer + diff. AC: mentions highlighted; untrusted-content handling.
- **US-3.6** MCP read tools. AC: OAuth/keys with scopes; read-only default; audit of calls.

### M4 Content, reports, tasks, agents (P4)
- Briefs (sources cited), writing assistant (Arabic readability + spelling variants), content plan, report builder + scheduled PDF (RTL-correct), tasks from issues, AI assistant over own data with confirm-before-act, WordPress plugin. AC per feature defined at phase start; all AI outputs labelled.

### M5 Keywords, competitors, local (P5)
- Keyword research with source + as_of on every metric; Arabic variants; gap; domain overview; daily SERP rank tracking; Maps grid; Chrome extension; Search Radar; Google updates. AC: no metric without provider attribution.

### M6 Backlinks & local listings (P6) · M7 Agency, white-label, public API, ads/traffic (P7)
Defined at phase start; parity targets in feature-parity-matrix.md.

## 5. Non-functional requirements
Performance, accessibility, security, observability, i18n per Part 4 §15. Availability target after launch per Part 4 §15.4 (target). Privacy per global-market-and-i18n.md §4. Every screen implements 5 states (Part 2 §9.5).

## 6. Analytics & success metrics
Event taxonomy in Part 2 (per screen). Metric definitions in value-add-differentiation.md §6. No targets set until baseline measured.

## 7. Release criteria per phase
Definition of Done in roadmap-and-dod.md. QA rubric ≥ 9/10 per task (Part 4 §17).

## 8. Open questions (for Othman)
See final report; tracked in risk-register.md and adrs-proposed.md.
