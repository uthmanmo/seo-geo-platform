# Phased Roadmap, Milestones & Definition of Done
Draft 2026-12-03. Phases follow docs/00-master.md (Blueprint wins on conflict). No dates are promised; milestones are gates, not deadlines (dates TO DECIDE by Othman).

| Phase | Scope | Milestone (exit gate) | Phase DoD (in addition to per-task DoD in engineering-standards-global.md §4) |
|---|---|---|---|
| P0 Foundations | monorepo, env, DB + RLS (ADR-004), credits ledger (ADR-005), auth, workspaces, jobs, design system, i18n/RTL, app shell, content | **M0**: a new user can sign up (AR/EN), verify (file email), create workspace, invite, see Today/Sites/Settings/Credits; admin sees jobs; CI fully green | all 15 p0-spec tasks done; ASVS L2 items for auth/session tracked; a11y manual pass; STATE.md complete |
| P1 Audit + GEO readiness | crawler, audit, GEO readiness, schema builder, free tools, marketing site, help center, notifications/PWA, observability | **M1**: user adds site → first audit + GEO readiness in < 3 min for small sites (measured); public free AI readiness tool live | security review of crawler (SSRF tests), methodology page published, native Arabic review of P1 copy |
| P2 Search Console | GSC connect, performance, indexing, GSC avg position | **M2**: GSC data visible with Arabic variant grouping | OAuth scopes minimal; token encryption verified |
| P3 GEO visibility (BYOK) | provider adapters, prompt sets, runs, dashboard, answer viewer, citations, MCP read tools, API keys | **M3**: tracked prompts across ≥ 1 engine with variance (number of engines TO DECIDE by ToS review) | ToS review signed off per provider; injection tests; spend caps enforced |
| P4 Content + reports | briefs, writing assistant, plan, report builder + PDF, tasks, agents, WordPress plugin, MCP write tools | **M4**: agency can send a branded AR/EN PDF report | AI disclosure labels; PDF RTL checks |
| P5 Keywords/competitors/local | provider integration, rankings SERP, Maps grid, keyword tools, Chrome extension, Search Radar, Google updates | **M5** | provider attribution on every metric |
| P6 Backlinks + local listings | backlink analytics/audit/gap/outreach, review management, approval-gated GBP drafts | **M6** | AUP enforcement |
| P7 Agency/API/extras | white-label, client portal, public API GA, ads/traffic research (if viable) | **M7** | API versioning + docs |

[Owner decisions, Dec 10](owner-decisions-2026-12-10-local-social-ads.md): M6 adds review management and Google Business Profile. GBP suggestions, replies and scheduling require explicit user approval; never auto-publish. Social tools and generation are deferred. Ads diagnostics are deferred until Google integration and payments both prove out in the market. These decisions grant no connected or live action.

Billing: ships when Blueprint schedules it (likely after P1 validation); payments-architecture.md + pen test before go-live.
