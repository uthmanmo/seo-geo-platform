# Feature Parity Matrix — Rasad vs Rankdar vs Semrush (+ GEO beyond both)
Draft 2026-12-03. Sources: Rankdar = rankdar.com homepage study only (features inside the product **unverified**). Semrush = public KB pages "Semrush Toolkits" (semrush.com/kb/244), "Subscriptions" (kb/1011), "SEO Toolkit" (kb/806), "AI Visibility Toolkit" (kb/1493), "Traffic & Market" (kb/1121) and semrush.com/features, read 2026-12-03 — names and scope **TO VERIFY** before any public comparison claim. Semrush's toolkit list at that date: SEO, AI Visibility, Traffic & Market, Local, Content, Social, Advertising, AI PR, plus data products (API).
Legend — Rankdar/Semrush: ✓ = advertised publicly, ? = unclear, — = not seen. Cost model: **Free** (included, own compute), **Credits** (metered; credit values defined by price catalog + ADR-005, not here), **BYOK** (user's own provider key; we pass cost through without markup — TO DECIDE), **Provider TBD** (needs a paid data provider; TO VERIFY options + ToS).
Phases: P1 audit + GEO readiness · P2 Search Console + rankings basics · P3 GEO visibility (BYOK) · P4 content + reports + tasks + agents · P5 keyword/competitor/local data · P6 backlinks + local listings · P7 agency/white-label/API/ads/traffic estimates. (Align with docs/00-master.md; Blueprint wins on conflict.)

## Dec 10, 2026 update: First-party analytics gaps

Internal roadmap only. Do not publish these comparisons. The docs below authorize no external account, connected API or release action. Competitor facts refer to public documentation, not product trials.

| Gap | Semrush documentation | Rasad internal build specification |
| --- | --- | --- |
| GA4 connection | [Documents connections to Google Analytics and Search Console](https://www.semrush.com/kb/857-google-analytics-and-search-console) | [Read-only GA4 connection](specs/ga4-connection.md); flagged and fixture-only until approved |
| Historical data | [Coverage varies by toolkit and dataset](https://www.semrush.com/kb/64-historical-data) | [First-party history](specs/first-party-history.md); show source lineage and missing dates, no reconstructed competitor history |
| Looker Studio | [Direct connectors for specific Guru and Business toolkits](https://www.semrush.com/kb/1197-data-studio-semrush-integration) | [Versioned CSV export](specs/looker-studio-export.md); manual import, no live connector in v1 |

## Dec 10, 2026 update: Search measurement and enterprise identity

| Gap | Semrush documentation | Rasad internal build specification |
| --- | --- | --- |
| Keyword cannibalization | [Position Tracking cannibalization report](https://www.semrush.com/kb/1066-position-tracking-cannibalization-report) | [GSC-based page overlap signals](specs/keyword-cannibalization.md); evidence labels, no automatic remediation |
| SEO share of voice | [Volume-weighted tracked-set estimate](https://www.semrush.com/kb/549-position-tracking-overview-manual) | [Modeled share within an explicit cohort](specs/seo-share-of-voice.md); not measured traffic or market share |
| Enterprise SSO | [SAML with domain verification controls](https://www.semrush.com/kb/1609-saml-sso) | [Enterprise SSO](specs/enterprise-sso.md); propose OIDC first, do not claim SAML or SCIM |

## Dec 10, 2026 update: Semrush gap decisions

See the [owner decision](owner-decisions-2026-12-10-local-social-ads.md). The matrix does not authorize external integrations or release.

| Gap | Public Semrush documentation | Rasad decision |
| --- | --- | --- |
| Traffic and market analytics | [Traffic estimate methodology](https://www.semrush.com/kb/1211-how-semrush-turns-traffic-data-into-traffic-intelligence) | [Traffic and market analytics](specs/traffic-market-analytics.md); held pending a credible licensed source |
| Social toolkit | [Social Toolkit plans and limits](https://www.semrush.com/kb/1544-social-toolkit-pricing-and-plans) | [Social toolkit](specs/social-media-toolkit.md); deferred |
| Advertising suite | [Advertising Toolkit](https://www.semrush.com/kb/801-advertising-toolkit) | [Advertising research suite](specs/advertising-suite.md); separately held, no ad management or spend |
| Listings and review management | [Local listing API](https://developer.semrush.com/api/v4/local/listing-management/) | [Listings and review management](specs/listings-review-management.md); review management added to M6, no provider writes |

## Dec 10, 2026 update: Rankdar technical tools

Rankdar evidence is from its [public descriptions](https://rankdar.com/), not signed-in testing.

| Gap | Public evidence | Rasad internal build specification |
| --- | --- | --- |
| Schema builder | Advertises schema generation in plain words and WordPress application | [Local JSON-LD builder](specs/schema-builder.md); no install or publishing |
| Sitemap generator and submission | Advertises sitemap generation, checking and steps to submit | [Verified-site sitemap export](specs/sitemap-generator-submission.md); submission adapter separately gated |
| Internal linking | Advertises internal links in content tooling | [Stored audit link graph and suggestions](specs/internal-linking-tool.md); no CMS writes |
| Content decline monitor | Advertises content monitor and reminders; exact algorithm unverified | [First-party decline monitor](specs/content-decay-monitor.md); evidence and missing data visible |

## Dec 10, 2026 update: Rankdar gap decisions

| Gap | Rankdar [public description](https://rankdar.com/) | Rasad decision |
| --- | --- | --- |
| Social content generator | Advertises social posts and short-video scripts | [Social content generator](specs/social-content-generator.md); deferred |
| Business Profile | Advertises Maps and profile work | [Profile actions](specs/google-business-profile-actions.md); M6, user approval for suggestions, replies and scheduling; never auto-publish |
| Google Ads agent | Advertises account reads and checks | [Ads diagnostics](specs/google-ads-account-agent.md); deferred until Google integration and payments prove out in the market |

## Dec 10, 2026 update: Credit packs and M6 link review

| Gap | Rankdar [public description](https://rankdar.com/) | Rasad internal build specification |
| --- | --- | --- |
| One-off pack | Advertises credit packs without a subscription, with a validity period | [One-off credit top-up](specs/one-off-credit-top-up.md); purchased credits never expire and live checkout is gated |
| Bulk link checker and disavow | Advertises Link Checker and a disavow file | [M6 link checking and disavow review](specs/m6-backlinks-bulk-check-disavow.md); offline review and manual export only |

## A. Technical & on-page

| Feature | Rankdar | Semrush | Our plan | Data source | Notes |
|---|---|---|---|---|---|
| Site audit (crawl, issues by severity) | ✓ | ✓ Site Audit | P1, Credits (per pages crawled) | own crawler | Arabic-specific checks (lang/dir attrs, mixed-script slugs, hreflang ar) |
| Page-level audit / On-page checker | ? | ✓ On Page SEO Checker | P1 Free per page, P4 recommendations | own crawler + GSC | ideas tied to target queries/prompts |
| Core Web Vitals | ? | ✓ (in audit) | P1 | CrUX API / PSI API (free, quota TO VERIFY) + GSC | field vs lab clearly labelled |
| Sitemap generator/validator | ✓ | ✓ (audit) | P1 Free | own | — |
| Schema builder & validator | ✓ | ? | P1 Free tool + in-app | own | JSON-LD AR fields |
| Robots.txt / AI-bot access tester | ? | ✓ AI Search Health in Site Audit | P1 Free | own | per-bot rules (GPTBot, ClaudeBot, PerplexityBot, Google-Extended… names TO VERIFY) |
| Log-file analysis | — | ✓ (Log File Analyzer, TO VERIFY current) | P5+ TO DECIDE | user upload | sees real AI-bot hits |
| Internal linking analysis | ? | ✓ (audit) | P1 | own crawler | — |
| Monitoring + alerts on changes | ? | ✓ | P1 scheduled audits | own | diff since last crawl |

## B. GEO / AI visibility

| Feature | Rankdar | Semrush | Our plan | Data source | Notes |
|---|---|---|---|---|---|
| AI visibility score / overview | ✓ (AI Overviews, ChatGPT, Gemini, Perplexity) | ✓ Visibility Overview | P3, BYOK + Credits | BYOK LLM APIs; AI Overviews via SERP provider TBD | API answers ≠ consumer app answers — disclosed in Methodology |
| Prompt tracking | ? | ✓ Prompt Tracking | P3 | BYOK | scheduled runs, multi-run |
| Prompt research (volume) | ? | ✓ Prompt Research | P5 TO DECIDE | no reliable free source — TO VERIFY | never invent "prompt volume"; offer prompt suggestions from GSC queries instead |
| Brand performance: share of voice, sentiment, narratives | ? | ✓ Brand Performance | P3 | BYOK + own classifier | sentiment method + error rates disclosed |
| Competitor AI positioning | ? | ✓ Competitor Research | P3 | BYOK | — |
| Citation/source tracking | ? | ✓ (citations in backlinks) | P3 | answer citations where engine returns them | citation gap → content brief |
| AI search site audit | ? | ✓ | P1 (GEO readiness) | own | — |
| **Beyond both:** multi-run variance (N runs, mention rate with interval) | — | ? | P3 | BYOK | core honesty feature |
| **Beyond:** Arabic dialect prompt sets (Gulf, Egyptian, Levantine, Maghrebi, MSA) | ? | — | P3 | BYOK | native-written templates |
| **Beyond:** entity & knowledge checks (Organization schema, sameAs, Wikidata presence TO VERIFY approach) | — | ? | P1/P3 | own + public data | — |
| **Beyond:** llms.txt check/generator | ? | ? | P1 Free | own | proposal status TO VERIFY; presented as optional |
| **Beyond:** AI crawler access matrix + real bot hits (logs) | — | partial | P1 + P5 | own | — |
| **Beyond:** chunkability/answerability scoring of pages | — | — | P4 | own heuristics + BYOK | labelled heuristic |
| **Beyond:** answer diff between runs/time | — | ? | P3 | own storage | — |
| **Beyond:** open methodology page | — | — | P1 | — | trust differentiator |

## C. Keywords

| Feature | Rankdar | Semrush | Our plan | Data source | Notes |
|---|---|---|---|---|---|
| Keyword overview (volume, KD, CPC, intent) | ✓ | ✓ Keyword Overview | P5, Credits | Provider TBD (e.g. DataForSEO-type APIs TO VERIFY) or BYOK | Google Ads Keyword Planner access via user account TO VERIFY ToS |
| Keyword ideas (Magic Tool-like) | ✓ | ✓ Keyword Magic Tool | P5 | Provider TBD + GSC | — |
| Arabic spelling variants | ✓ | — | P1 Free (rules) / P5 with volumes | own rules | differentiator shared with Rankdar |
| Keyword strategy/clusters/manager | ? | ✓ Keyword Strategy Builder / Manager | P5 | own clustering (embeddings via BYOK or local model) | — |
| Keyword gap | ✓ | ✓ Keyword Gap | P5 | Provider TBD | — |
| Organic traffic insights (GSC/GA) | ? | ✓ Organic Traffic Insights | P2 Free | GSC (+GA4 TO VERIFY) | first-party data = no provider cost |

## D. Rankings & local

| Feature | Rankdar | Semrush | Our plan | Data source | Notes |
|---|---|---|---|---|---|
| Daily rank tracking by country/city/device | ✓ | ✓ Position Tracking | P2 (GSC avg position Free) / P5 true daily SERP, Credits | SERP provider TBD or BYOK | clearly separate GSC average vs SERP snapshot |
| SERP features tracking | ? | ✓ | P5 | SERP provider | — |
| Maps grid rank tracker | ✓ | ✓ Map Rank Tracker | P5, Credits per grid point | SERP/Maps provider TBD; Google Maps ToS TO VERIFY | heatmap + table fallback |
| Listing management (directories) | ? | ✓ Listing Management | P6+ TO DECIDE | partner APIs TO VERIFY | likely partner, not build |
| GBP management, posts, reviews | ? | ✓ (GBP AI agent) | M6, drafts first | Google Business Profile API (access approval TO VERIFY) | explicit user approval for suggestions, replies and scheduling; never auto-publish |
| Review generation/response | ? | ✓ | M6 review management, drafts first | GBP API (gated) | no connected writes |

## E. Competitors, traffic & market

| Feature | Rankdar | Semrush | Our plan | Data source | Notes |
|---|---|---|---|---|---|
| Domain overview / compare domains | ✓ | ✓ | P5 | Provider TBD | — |
| Organic rankings / top pages of any domain | ✓ | ✓ | P5 | Provider TBD | — |
| Traffic analytics / estimates | ? | ✓ Traffic & Market | P7+ TO DECIDE | Provider TBD — expensive; may not ship | always "estimate" |
| Market overview / audience | — | ✓ | P7+ TO DECIDE | Provider TBD | — |
| Competitor monitoring (new content/changes) | ? | ✓ Competitor Monitoring | P5 | own crawler on competitor sitemaps (robots respected) | — |

## F. Backlinks

| Feature | Rankdar | Semrush | Our plan | Data source | Notes |
|---|---|---|---|---|---|
| Backlink analytics | ✓ | ✓ Backlinks | P6, Credits/BYOK | Provider TBD (link index required) | GSC links report for own site Free (P2) |
| Backlink audit (toxic signals) | ? | ✓ Backlink Audit | P6 | Provider + own heuristics | labelled heuristic; disavow guidance cautious |
| Backlink gap | ✓ | ✓ Backlink Gap | P6 | Provider | — |
| Outreach / link building CRM | ? | ✓ (Link Building tool, TO VERIFY current) | P6 lite | own; user sends from own mailbox | anti-spam AUP |

## G. Content & social

| Feature | Rankdar | Semrush | Our plan | Data source | Notes |
|---|---|---|---|---|---|
| Topic research / topic finder | ✓ | ✓ Topic Research / Topic Finder | P4 | GSC + SERP provider + BYOK LLM | — |
| SEO brief generator | ✓ | ✓ SEO Brief Generator | P4 Credits/BYOK | BYOK LLM + SERP | briefs cite sources |
| AI article generator | ✓ | ✓ AI Article Generator | P4 BYOK | BYOK LLM | human-in-the-loop, AI disclosure |
| Writing assistant / content optimizer | ✓ | ✓ SEO Writing Assistant / Content Optimizer | P4 | own + BYOK | Arabic readability |
| Content audit | ? | ✓ (Content Audit, TO VERIFY current) | P4 | GSC + crawler | — |
| Content plans/calendar | ✓ | ? | P4 Free | own | — |
| Content repurposing / social posts | ✓ | ✓ Content Repurposing / Social Toolkit | Deferred | BYOK TO VERIFY | no work now |
| Social scheduling & analytics | ? | ✓ Social Toolkit | Deferred | platform APIs TO VERIFY | no work now |
| Digital PR / AI PR | — | ✓ AI PR Toolkit | P7+ TO DECIDE | — | — |

## H. Ads

| Feature | Rankdar | Semrush | Our plan | Data source | Notes |
|---|---|---|---|---|---|
| Advertising research (competitor PPC) | ? | ✓ Advertising Toolkit | P7+ TO DECIDE | Provider TBD | — |
| PLA / shopping research | — | ✓ (TO VERIFY current) | P7+ TO DECIDE | Provider TBD | — |
| Google Ads AI agent | ✓ | ? | Deferred | Google Ads API (developer token approval TO VERIFY) | wait for Google integration and payments to prove out |

## I. Reporting, workflow, agency, platform

| Feature | Rankdar | Semrush | Our plan | Data source | Notes |
|---|---|---|---|---|---|
| PDF client reports | ✓ | ✓ My Reports / reports builder | P4 | own | RTL-correct PDF |
| Scheduled reports | ? | ✓ | P4 | own | — |
| Projects per site | ? | ✓ Projects | P0 (sites) | own | — |
| Tasks / to-dos from issues | ? | ? | P4 | own | — |
| AI agents (SEO agent, assistant) | ✓ (SEO Agent, Compass, Ads agent) | ✓ (AI features, TO VERIFY names) | P4 | BYOK LLM + our tools via MCP-style service layer | confirm-before-act |
| White-label, client portal | ✓ | ✓ (Agency features, TO VERIFY) | P7 | own | custom domain for reports |
| Team roles | ? | ✓ | P0 | own | Owner/Admin/Editor/Viewer |
| Public API | ? | ✓ API (separate) | P7 (internal earlier) | own | same service layer as MCP |
| MCP server for AI clients | ✓ (Claude/ChatGPT) | ? TO VERIFY | P3 read-only, P4 write tools | own | see mcp-and-ai-integrations.md |
| WordPress plugin | ✓ | ? | P4 | own | verify site, push schema/meta drafts |
| Chrome extension | ✓ | ✓ SEOquake etc. | P5 | own | on-page + SERP overlay |
| PWA + push notifications | ✓ | — | P1 | own | web push (iOS support constraints TO VERIFY) |
| Local payments (mada, Apple Pay, STC Pay…) | ✓ (stated) | ? | when billing ships | payment provider TBD (TO VERIFY) | see global-market-and-i18n.md |
| Credits pricing + free tier | ✓ | subscriptions + limits | P0 display; billing later | price catalog + ADR-005 | no prices in docs |
| Free tools (Search Radar, Google updates, AI readiness) | ✓ | ✓ (free limited queries, Sensor) | P1/P5 | own | lead magnets |
| Academy / education | ? | ✓ Academy | P1 content | own | — |
| Multi-language UI | AR (+EN?) | many (TO VERIFY list) | AR default, EN, more later | — | — |
