# Dashboard & Admin Control Spec: customer dashboard + Super-Admin back office (programming-ready)
Date: 2026-12-03 (Othman t571u: «داشبورد كاملة احترافية للتحكم في كل شيء»). Priority: **P1/P2, not blocking P0**. Builds on Part 2 (screens), Part 3 (states), security-architecture §RBAC/MFA, payments-architecture §11, mcp §7, color-tokens.css. Credits/ledger values are **display-only from the API (ADR-005, untouched)**.

## 0. Shared building blocks (build once, reuse everywhere)
- **App shell:** a logical-property sidebar (start side, flips in RTL), a workspace switcher, global search (⌘/Ctrl-K), notifications bell, language switcher (§global access in global-market-and-i18n.md §9) and user menu. Light theme by default.
- **DataTable** (React Aria `Table` + TanStack Query): server-side pagination (cursor), sort, column chooser, saved views, density toggle, sticky header, row selection with **bulk-action bar**, CSV/XLSX export (async job for >10k rows), URL-synced filters (`?f[status]=active&sort=-createdAt`), keyboard navigation, RTL-aware column order.
- **FilterBar:** typed filters (enum, date range in the user's TZ, numeric range, text, tags). Chips are removable; "Clear all".
- **Detail drawer + full page:** the drawer is for quick view; the full page is for edits. Every destructive action shows a confirm dialog with the typed resource name for irreversible actions. Zero-delete rule: "archive", not delete, except legal erasure flows.
- **AuditTrail component:** per-entity timeline (`who, what, when (user TZ), from IP/country, before→after diff`).
- **States:** loading skeletons, empty (illustrated, one primary action), error (retry + support ref ID), permission-denied (explains which role is needed), partial-data banners (provider degraded).
- **Audit event naming:** `domain.entity.action` (e.g. `admin.plan.updated`), append-only `audit_log` table, actor, `actor_type` (user|staff|system|api_key), `impersonator_id` nullable, `workspace_id`, `target`, `diff jsonb`, `ip`, `ua`, `request_id`. Retention TO DECIDE (legal).
- **Routes:** customer `/{locale}/app/w/{workspaceSlug}/...`. Admin `/{locale}/admin/...` on a **separate subdomain** (`admin.` TO DECIDE) with staff SSO + mandatory MFA (passkey preferred), IP allowlist optional, sessions ≤ 12 h (TO DECIDE).

---
## A. Customer dashboard
Roles (workspace): **Owner, Admin, Member, Viewer, Billing** (+ Client-viewer for agency report sharing, P2). Matrix in §C.

### A.1 Overview (home)
- **Widgets:** Visibility score (SEO + GEO combined, with a definition tooltip); GEO share-of-answer by engine (sparkline, last 7/30/90 days); Site health (audit score + issues by severity); Top movers (keywords/pages); Tasks due; Credits balance (display-only API) + trial chip; Recent alerts; "Next best action" card (one).
- **Wireframe:** a 12-column grid. Row 1 holds a large Visibility card (8 columns) and a Next best action card (4). Row 2 has 3 module cards. Row 3 has an activity feed and tasks. On mobile, cards stack in priority order.
- **Filters:** site selector, date range, market/language.
- **Empty state:** "Add your first site to see how search and AI see you." CTA **Add site**.
- **RBAC:** all roles view. Customize layout: Owner/Admin (saved per user).
- **Audit:** none (read-only); layout changes go to user prefs.

### A.2 Sites
- **Screens:** list, add site wizard (URL → verify ownership via DNS TXT/HTML file/GSC → markets/languages → competitors → first audit), site settings (crawl scope, robots override, schedules, markets), verification status.
- **Table:** name, domain, verification, markets, last audit, health score, GEO score, owner. Filters: verification, market, score range, tag. **Bulk:** tag, schedule audit, archive, transfer to project.
- **RBAC:** add/edit = Owner/Admin; Member edits settings if granted per-site; Viewer read-only.
- **Audit:** `site.created|verified|settings.updated|archived`.
- **Empty:** wizard CTA. **Errors:** verification failure with exact fix steps per method.

### A.3 Projects
Group sites/keywords/prompts for a goal or client. Screens: list, board (status), project detail (scope, members, goals, linked reports). Bulk: archive, move items. RBAC: create = Owner/Admin/Member; delete = archive only Owner/Admin.

### A.4 SEO modules
- **Site audit:** run list, issues table (issue, severity, pages affected, first seen, status), filters (severity, category, status, page type), bulk (assign, mark fixed/ignored with reason, create tasks), page drill-down, export. Diff view between runs.
- **Keywords & rank tracking:** keyword list (keyword, market, device, position, change, URL, intent, volume*), filters, tags, bulk (tag, move, delete=archive, set target URL). *Volume source per provider, TO VERIFY.
- **Pages / content:** page inventory, content briefs, internal-link suggestions.
- **Backlinks (P5+):** referring domains, new/lost; source per provider.
- **Performance (CWV):** PSI/CrUX field + lab per template.
- **Search Console:** queries/pages from GSC (OAuth).
- **Empty states** explain how to unlock each (connect GSC, add keywords, run audit).

### A.5 GEO modules
- **Prompt sets:** prompts per market/language/intent; import CSV; versioned.
- **Visibility runs:** per engine (Gemini/ChatGPT/Perplexity…), with schedules, run history and cost estimate shown before run (display-only from API).
- **Answers explorer:** answer text, mentions, citations (domain + URL), sentiment (if enabled), competitors mentioned. Filters: engine, prompt, market, mentioned/not, cited/not, date. Bulk: tag, add to report, create task.
- **Share of answer & citations dashboards**, entity health (Wikidata/Wikipedia/KG presence), GEO readiness audit (schema, llms.txt policy TO VERIFY, crawler access).
- **Transparency:** every metric links to "how we measure" and shows engine/model/date. Answers are samples, never presented as "all users see this".

### A.6 Reports
Builder (drag sections: KPIs, charts, tables, notes), white-label (P2: logo, colors, custom domain TO DECIDE), schedules (email PDF/link), share links (expiring, password optional), AR/EN per report. Table: name, sites, schedule, last sent, recipients. Bulk: pause, duplicate, archive. RBAC: create/edit Owner/Admin/Member; share externally Owner/Admin (configurable). Audit: `report.shared|scheduled|link.revoked`.

### A.7 Team
Members table (name, email, role, MFA status, last active, sites access), invites (pending/expired/resend), roles, per-site access, SSO (P2+, TO DECIDE), "require MFA for all members" toggle (Owner). Bulk: change role, remove, resend invites. Audit: `member.invited|role.changed|removed`, `workspace.mfa_policy.updated`.

### A.8 Billing
Plan & usage (credits display-only from API), checkout via the PaymentRouter (Paddle globally, Tap in KSA; payments §11), invoices list (provider invoice or our ZATCA invoice PDF/XML for the PSP route), payment method (hosted portal link), cancel/resume, billing details (legal name, VAT number, address, country). RBAC: Owner + Billing only. Audit: `billing.plan.changed|canceled|details.updated`.

### A.9 API keys
List (name, prefix, scopes, created by, last used, expires), create (shown once, copy), rotate, revoke, scopes picker, IP allowlist (P2), usage chart, MCP connections (OAuth clients granted). RBAC: Owner/Admin. Audit: `apikey.created|rotated|revoked`. Secrets: only hashes are stored (security-architecture).

### A.10 Integrations
Cards: Google Search Console, GA4, Bing Webmaster, WordPress plugin, Slack/Teams/email alerts (P2), BYOK AI keys (OpenAI, Gemini, Perplexity, Mistral…; mcp §7), webhooks (P2). Each card shows status (connected/error/expired), scopes and a disconnect button. BYOK keys go through the vault-style encrypted store and are never displayed after save.

### A.11 Notifications
Center (inbox with filters: type, site, read/unread), preferences matrix (event × channel: in-app/email/Slack), alert rules (e.g. "GEO share drops > X%", "critical audit issue"), quiet hours in user TZ, digest frequency. Bulk: mark read, mute type.

---
## B. Super-Admin back office (staff only)
Staff roles: **Super-Admin, Ops Admin, Support, Billing Ops, Content Editor, Localization Manager, Analyst (read-only), Security Officer**. Matrix in §C. Every admin page writes an audit event for each mutation. Sensitive reads (PII, impersonation, exports) are also audited.

### B.1 Users
Table: name, email, locale, country, created, last login, MFA, status (active/suspended/locked), workspaces, flags. Filters: status, country, MFA, created range, plan, risk score. Detail: profile, sessions (revoke), MFA reset (requires a second staff approval, "4-eyes"), linked workspaces, audit timeline, support tickets. Bulk: suspend, unlock, force logout, tag, export (audited, PII-masked by default).

### B.2 Workspaces
Table: name, owner, plan, trial state/end date, sites, members, credits (display-only), MRR (from billing view), country, created. Actions: extend trial (bounded by config and audited with a reason), change plan (via provider, no manual ledger edits), suspend, transfer ownership (4-eyes), add internal note.

### B.3 Plans & trial config
Versioned config editor (form + JSON diff view) for plans, limits, features and `trialConfig` (semrush spec D.2). Flow: draft → review (second admin) → publish → effective-from timestamp. Running trials keep their version. Preview "what a new trial gets". RBAC: Super-Admin publish; Ops Admin draft.

### B.4 Feature flags
Flags with targeting (workspace, plan, country, locale, % rollout, staff-only), kill switch, schedule, owner, expiry reminder (stale flags). The provider (OpenFeature-compatible, ADR TO DECIDE) is evaluated server-side. Audit every change.

### B.5 Pricing config
Price catalog per plan × currency × provider (Paddle price IDs, Tap amounts in SAR), with tax-inclusive/exclusive flag, localized display and effective dates. A **sync check** compares our catalog with the provider catalog and flags drift. No price values are invented: all are TO DECIDE by Othman.

### B.6 Payments, invoices & refunds (view + controlled actions)
Tables: transactions (provider, status, amount, currency, country, method, workspace), subscriptions, invoices (provider/ZATCA status: reported/cleared/failed), refunds, chargebacks, webhook log (received, verified, processed, retries; replay button for Ops). Refund action: amount ≤ remaining, reason required, 4-eyes above a threshold (TO DECIDE), executed through `PaymentProvider.refund` with an idempotency key. Reconciliation report (daily) shows mismatches.

### B.7 AI provider registry
From `providers.yaml` (mcp §7): status, health (latency, error rate, circuit state), quotas used vs limits, ToS review date + reviewer, costs (platform spend per day/provider/model), enable/disable, routing weights for utility tasks, model deprecation warnings. Enabling requires a ToS review record. Platform keys are shown only as a masked reference to the secret manager, never as values.

### B.8 Jobs & queues
Queues (crawl, audit, geo-run, report, email, export, webhooks): depth, age of oldest, throughput, failure rate, DLQ. Job detail with logs/trace link. Actions: retry, cancel, move DLQ→queue (bulk), pause queue (Super-Admin/Ops, audited). Per-workspace fairness view.

### B.9 Audit logs
Global search across `audit_log` (actor, workspace, action, target, date range, IP/country, impersonation flag), export (audited), saved queries, alert rules for sensitive actions (e.g. MFA reset, role escalation, refund > threshold). Read-only: nobody can edit or delete entries (append-only, WORM storage option TO DECIDE).

### B.10 CMS: blog, academy, changelog
Content types: Post, Course/Lesson, Changelog entry, Glossary term, Help article. Fields include locale variants (linked translations), slug per locale, SEO meta, schema type, author, reviewer, status (draft → in review → scheduled → published), hreflang auto-generated from linked variants. A rich editor with RTL support and preview per locale/theme, plus a media library (alt text required per locale). Changelog entries can trigger in-app "What's new". Build-vs-buy (headless CMS) is TO DECIDE (ADR).

### B.11 i18n catalog editor
Grid of keys (namespace, key, per-locale values, status: missing/machine/reviewed/approved, last editor), with filters (namespace, locale, status, placeholder errors). ICU validation on save (placeholders must match the source), length-budget warnings, screenshot context, glossary hints, comments, export/import (XLIFF/JSON), and a publish step that creates a versioned catalog bundle (CDN). Roles: Localization Manager approves; translators edit assigned locales. Sync with `catalog-seed` format.

### B.12 Email templates
Templates per event × locale (MJML/React Email, TO DECIDE), with variables schema, preview with sample data, RTL preview, send test to self only, transactional vs marketing flag (consent rules), versioning, deliverability stats (sent/bounced/complained via provider).

### B.13 Support tickets & impersonation
Tickets (from in-app widget/email): status, priority, workspace, assignee, SLA timer, macros (localized). **Impersonation:** "view as user" requires a ticket ID + reason + user consent toggle where required (TO VERIFY legal). It is **read-only by default**; write mode needs Super-Admin approval. A persistent banner shows in the impersonated session, the session is time-boxed (e.g. 30 min, TO DECIDE), every action is logged with `impersonator_id`, the user is notified after the session (configurable by law), and billing/API-key/MFA screens are blocked during impersonation.

### B.14 Abuse & fraud
Signals: multiple trials (email/domain/IP soft signal), disposable emails, crawl-target abuse (crawling sites not owned or verified), excessive API use, payment risk flags from the provider, chargebacks. Queue of cases with evidence, actions (rate-limit, suspend, require verification, ban domain), appeals, all audited. Rules engine config (thresholds TO DECIDE).

### B.15 System health / SLO
SLO dashboard: availability, p95 latency per API group, job success rate, crawl freshness, GEO run success, webhook processing lag, error budget burn. Links to Grafana/OTel (system-architecture). Incident banner control (status page message per locale). Maintenance mode per region.

### B.16 Analytics / BI
Product funnel (visit → sign-up → first site → first audit → aha → paid), trial conversion, activation by locale/country, retention cohorts, MRR/churn (from billing events), usage by module, AI cost per workspace vs revenue. Built on the warehouse (TO DECIDE), with privacy (aggregates by default, consent-aware). Export for Analyst role.

---
## C. Roles & permissions matrix
Legend: ✅ full · 👁 read · ⚙ limited/conditional · — none
**Customer workspace**

| Capability | Owner | Admin | Member | Viewer | Billing |
|---|---|---|---|---|---|
| View dashboards/modules | ✅ | ✅ | ✅ | 👁 | 👁 (overview) |
| Sites: add/verify/settings | ✅ | ✅ | ⚙ per-site | — | — |
| Run audits / GEO runs (spends credits) | ✅ | ✅ | ✅ (within per-member cap, TO DECIDE) | — | — |
| Reports: create / share externally | ✅/✅ | ✅/✅ | ✅/⚙ | —/— | — |
| Team & roles | ✅ | ⚙ (cannot change Owner) | — | — | — |
| Billing & invoices | ✅ | 👁 | — | — | ✅ |
| API keys / integrations / BYOK | ✅ | ✅ | ⚙ (own personal tokens, P2) | — | — |
| Workspace security (MFA policy, SSO) | ✅ | 👁 | — | — | — |
| Archive workspace / transfer ownership | ✅ | — | — | — | — |

**Staff (back office)**

| Area | Super-Admin | Ops Admin | Support | Billing Ops | Content Editor | Localization Mgr | Analyst | Security Officer |
|---|---|---|---|---|---|---|---|---|
| Users/workspaces | ✅ | ✅ | 👁 + ⚙ unlock/resend | 👁 | — | — | 👁 (masked) | 👁 |
| MFA reset / ownership transfer | ✅ (4-eyes) | ⚙ (4-eyes) | — | — | — | — | — | ✅ approve |
| Plans/trial/pricing config | ✅ publish | ⚙ draft | — | ⚙ pricing draft | — | — | 👁 | 👁 |
| Feature flags | ✅ | ✅ | — | — | — | — | 👁 | 👁 |
| Payments/refunds | ✅ | 👁 | 👁 | ✅ (4-eyes over threshold) | — | — | 👁 | 👁 |
| AI provider registry | ✅ | ✅ | — | — | — | — | 👁 | 👁 |
| Jobs & queues | ✅ | ✅ | 👁 | — | — | — | 👁 | 👁 |
| Audit logs | 👁 | 👁 | ⚙ (own tickets) | ⚙ (billing) | — | — | 👁 | ✅ (+ export) |
| CMS | ✅ | — | — | — | ✅ | ⚙ translations | — | — |
| i18n catalog | ✅ | — | — | — | ⚙ | ✅ | — | — |
| Email templates | ✅ | ⚙ | — | — | ✅ | ⚙ translations | — | — |
| Tickets & impersonation | ✅ | ⚙ | ✅ (read-only impersonation) | ⚙ | — | — | — | 👁 audit |
| Abuse & fraud | ✅ | ✅ | ⚙ flag | ⚙ payment flags | — | — | 👁 | ✅ |
| System health/SLO | ✅ | ✅ | 👁 | — | — | — | 👁 | 👁 |
| Analytics/BI | ✅ | 👁 | — | 👁 revenue | — | — | ✅ | — |

Enforcement: permission checks happen in the API (policy functions, deny by default) and in Postgres RLS for tenant data (ADR-004, untouched). The UI only hides affordances. Staff access to tenant data goes through audited service paths, not direct DB access.

---
## D. Build tasks (P1/P2, not blocking P0; appended to build-plan-tasks.md)
- **T1.D1** App shell + DataTable/FilterBar/BulkBar/AuditTrail primitives (RTL, a11y, URL state). AC: axe clean, keyboard-only flows, RTL snapshot tests.
- **T1.D2** `audit_log` schema + writer middleware + AuditTrail UI. AC: every mutation endpoint is covered (lint rule/test that fails if a handler lacks an audit call).
- **T1.D3** Customer Overview + Sites + Team + Notifications. **T2.D4** SEO modules UI (audit, keywords, CWV, GSC). **T3.D5** GEO modules UI. **T2.D6** Reports builder + schedules. **T2.D7** Billing UI over the PaymentRouter. **T2.D8** API keys + Integrations + BYOK.
- **T1.D9** Admin app skeleton: separate subdomain, staff SSO + passkey MFA, staff RBAC policies, 4-eyes approval service. AC: penetration-style tests for privilege escalation; denied-by-default tests.
- **T2.D10** Users/Workspaces/Plans & trial config (versioned) / Feature flags. **T2.D11** Payments/invoices/refunds/webhook log + reconciliation. **T2.D12** AI provider registry + Jobs & queues. **T2.D13** Audit log explorer + alert rules. **P2: T2.D14** CMS + i18n catalog editor + email templates. **T2.D15** Tickets + impersonation (with banner/time-box/notifications). **T2.D16** Abuse & fraud. **T2.D17** SLO + BI dashboards.
Each task's DoD: QA rubric ≥ 9/10, AR+EN LQA, contrast per color-tokens.css, audit coverage, empty/error/permission states implemented, and Storybook stories in light + night.
