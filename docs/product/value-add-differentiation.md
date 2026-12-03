# Value-Add & Differentiation — Rasad
Draft 2026-12-03. Strategy hypotheses to validate with users; no market sizes, prices or targets invented. Competitor facts per feature-parity-matrix.md (TO VERIFY).

## 1. Differentiators (feasible on zero budget with free/BYOK AI + MCP)

| # | Differentiator | Why it matters | Feasibility | Phase |
|---|---|---|---|---|
| D1 | **Arabic-first GEO visibility** across answer engines with dialect prompt sets (Gulf, Egyptian, Levantine, Maghrebi, MSA) | AI answers differ by dialect/phrasing; global tools are English-first (hypothesis) | BYOK LLM APIs; native-written prompt templates | P3 |
| D2 | **Honest measurement**: multi-run variance, run counts, open methodology | builds trust where competitors show single scores (TO VERIFY their methods) | own stats code | P1 page, P3 data |
| D3 | **Arabic keyword & intent intelligence**: spelling-variant clustering, dialect synonyms, intent labels | Arabic queries fragment across spellings; merges real demand | own rules + GSC first, provider volumes later | P1 rules, P2 GSC, P5 volumes |
| D4 | **AI-citation audit**: which pages AI cites, why competitors are cited, what to create | turns GEO data into content actions | answer citations + crawler | P3–P4 |
| D5 | **One-click fix recommendations**: copy-paste snippets (schema JSON-LD, robots rules, meta, llms.txt), WordPress plugin to apply drafts | reduces effort (Fogg ability) | own generators; WP plugin | P1 snippets, P4 plugin |
| D6 | **Platform inside AI assistants (MCP)**: ask Claude/ChatGPT/Cursor "why did my AI visibility drop?" | meets users where they work; few competitors offer (TO VERIFY) | MCP TS SDK, read-only first | P3 |
| D7 | **Gulf/MENA market dashboards**: per-country/city views, local SERP features, Maps grids for GCC cities, Hijri-aware reporting option | local context | provider-dependent for SERP | P5 |
| D8 | **White-label AR/EN reports** with correct RTL PDFs | agencies serve bilingual clients | own report engine | P4/P7 |
| D9 | **Next-best-action engine**: one prioritized action across audit/GSC/GEO | clarity over dashboards | own scoring | P1→ |
| D10 | **Cost transparency**: cost preview on every paid action, BYOK pass-through | trust; price-sensitive markets | credits display (ADR-005 handles math) | P0→ |
| D11 | **Free Arabic SEO/GEO tools hub** (AI readiness, spelling variants, schema, robots/AI-bots tester, llms.txt, SERP preview) | acquisition + education | own | P1 |
| D12 | **Search Radar for Arabic SERPs** from our own tracked set | public authority/PR asset | own tracking | P5 |

## 2. Moat & defensibility
- **Data moat (compounding):** longitudinal Arabic GEO answer archive (with user permission, aggregated/anonymized — legal review TO VERIFY), Arabic variant/dialect lexicon refined by usage, issue→fix outcome data (which fixes moved metrics).
- **Methodology trust:** published, versioned methods; reproducible runs.
- **Workflow lock-in (healthy):** reports, schedules, tasks, client portals, integrations (GSC, WP, MCP).
- **Localization depth:** native Arabic UX, local payments/invoicing (when billing ships), regional support.
- **Community/content:** Academy + Arabic content hub + free tools → brand + backlinks.
- **Distribution via AI clients:** MCP presence in AI assistants' connector directories (submission TO VERIFY).
Honest weakness: no proprietary web-scale index; mitigated by BYOK/provider partnerships.

## 3. Monetization options (structures only; all numbers TO DECIDE)

| Model | How | Pros | Cons |
|---|---|---|---|
| Freemium + credits | free tier with limited monthly credits (amount TO DECIDE); paid plans include credits; top-ups | aligns with usage; Rankdar uses credits (TO VERIFY) | needs clear credit explainer (§10.10) |
| Seat/site-based plans | price by sites/members/tracked prompts | predictable | penalizes agencies if seats priced high |
| BYOK discount | lower plan price or no markup when user brings keys | zero-budget friendly | support burden for key setup |
| Agency tier | white-label, client portals, more sites | high willingness to pay (hypothesis) | feature depth needed |
| Annual prepay | discount TO DECIDE | cash flow | refunds policy |
| API/MCP usage | metered API access | developer channel | abuse controls |
| Services marketplace (later) | vetted experts fix issues; referral fee | value add | quality control, legal |
| Data reports / sponsorship of Search Radar (later) | — | brand | independence concerns |

Rules: local currency where supported, no dark patterns, cancel in 2 clicks, credit costs visible before action.

## 4. Go-to-market & growth loops
1. **Free tools loop:** user runs free AI readiness check → shareable result page (public GEO score with permission) → "track over time" sign-up → shares report → new users.
2. **Public GEO score checker:** "How visible is {brand} in AI answers?" lightweight, rate-limited, few prompts, labelled sample — upsell full tracking.
3. **Arabic content hub + Academy:** native Arabic guides on GEO/SEO → organic traffic + backlinks; dogfood our own GEO.
4. **Agency loop:** white-label reports carry an optional "Powered by" link (off on paid agency tier).
5. **MCP/AI-client loop:** users discover Rasad inside AI assistants; tools return links back to the app.
6. **WordPress plugin + Chrome extension:** distribution in their directories (review policies TO VERIFY).
7. **Partnerships:** hosting companies, web agencies, accelerators/incubators in GCC (programs TO VERIFY), university marketing programs, communities on X/LinkedIn.
8. **Changelog & build-in-public** in Arabic and English.
Launch markets: GCC first (KSA, UAE), English globally for GEO-curious marketers (see global-market-and-i18n.md).

## 5. MVP cut

| Ship first (MVP = P0 + P1 + slice of P2/P3) | Why | Later | Why later |
|---|---|---|---|
| Auth, workspaces, roles, credits display, AR/EN shell | foundation | Backlink index tools | expensive data |
| Site audit + GEO readiness + fix snippets | own crawler = zero data cost; immediate value | Traffic/market estimates | needs paid provider; credibility |
| Free tools hub | acquisition | Ads research, PLA | low fit for MVP persona |
| GSC connect + Arabic variant grouping | free first-party data, strong differentiator | Social scheduling, PR | out of core |
| GEO visibility BYOK (1–2 engines, multi-run) | headline differentiator | Listing management | partner-dependent |
| Basic PDF report AR/EN | agencies need proof | Full report builder, white-label portal | after usage data |
| MCP read-only tools | low cost, high novelty | MCP write tools, agents | safety first |

## 6. Success metrics framework (definitions; targets TO DECIDE after baseline)
- **Activation:** % of new workspaces reaching first insight (audit or GEO readiness result) within first session; time-to-first-insight (median).
- **Engagement:** weekly active workspaces (WAW) = workspaces with ≥1 meaningful action/week (action list TO DECIDE); actions completed from Next best action.
- **Retention:** workspace retention at week 1/4/12 cohorts.
- **Value delivered:** issues fixed (status changed + verified by recrawl); GEO mention-rate change after fixes (with variance).
- **Monetization (when billing):** free→paid conversion, MRR, ARPA, net revenue retention, refund rate, involuntary churn.
- **Acquisition:** free-tool runs → sign-up rate; organic sessions to hub; MCP connections.
- **Quality/trust:** support tickets per active workspace; NPS/CSAT (survey tool TO DECIDE); accessibility violations per release; CWV p75.
- **Unit economics:** provider cost per workspace (platform-paid features only), BYOK share.

## 7. Top risks & mitigations
See risk-register.md (R1 data costs, R2 ToS, R3 measurement honesty, R11 privacy, R13 scope creep are the top five).
