# Risk Register — Rasad
Draft 2026-12-03. Likelihood/Impact: L/M/H (qualitative, no invented probabilities). Owner: O = Othman, I = instinct, G = Grok Bot (docs/review).

| ID | Risk | L | I | Mitigation | Owner | Status |
|---|---|---|---|---|---|---|
| R1 | Data provider costs (SERP/keywords/backlinks) exceed zero budget | H | H | BYOK, GSC-first, own crawler, phase heavy data later, cache with as_of | O | open |
| R2 | Provider/Google ToS forbid automated querying used for GEO/rank tracking | M | H | ToS review per provider before adapter; prefer official APIs; legal note in Methodology | O/G | open |
| R3 | GEO measurement misleading (API ≠ consumer apps; variance) | H | H | multi-run, variance shown, methodology page, no "rank #1 in ChatGPT" claims | I | open |
| R4 | Tenant data leak | L | H | ADR-004 RLS + app checks + tests as app_user + audit | I/O | ADR-004 awaiting approval |
| R5 | Spec contradiction on balance calculation (ledger) | M | M | Othman decision on ADR-005 before T0.3 | O | blocked on Othman |
| R6 | Agent environment limits (no Docker, 120 s, restarts) cause lost work | H | M | push after every green task, STATE.md, ZIP fallback | I | mitigated |
| R7 | Single-maintainer beta dependency (embedded-postgres) | M | L | dev-only, guard test, CI uses official image | I | accepted |
| R8 | Arabic copy quality (non-native tone) | M | M | native review before launch; copy written natively | O | open |
| R9 | Payments availability for entity location (Stripe/local PSPs) | M | H | provider abstraction; decide after legal entity | O | open |
| R10 | ZATCA e-invoicing complexity | M | H | consider certified solution provider or MoR | O | open |
| R11 | Privacy law non-compliance (PDPL/GDPR) | M | H | lawyer review, consent manager, DPA, data map | O | open |
| R12 | Prompt injection via crawled content into agents/MCP | M | H | untrusted wrappers, confirm-before-act, no side-effect tools v1 | I | designed |
| R13 | Scope creep ("everything from Semrush") delays MVP | H | H | MVP cut in value-add-differentiation.md §5; phase gates | O | open |
| R14 | Trademark issues (names/logos of AI engines; working name "Rasad" availability) | M | M | text labels only; trademark/domain search before branding (TO VERIFY) | O | open |
| R15 | Abuse of free tools (SSRF, crawl abuse, scraping) | M | M | rate limits, SSRF guard, CAPTCHA threshold | I | designed |
| R16 | Security of instinct's GitHub token / secrets | L | H | fine-grained, single repo, expiry, vault flow, secret scan | O/I | mitigated |
| R17 | Font/icon license misuse | L | M | verify OFL/ISC licenses, commit license files | I | open |
| R18 | Performance on low-end phones in target markets | M | M | budgets, RUM, reduced motion/data | I | designed |
| R19 | Competitor response (Rankdar/Semrush add Arabic GEO) | M | M | speed, honesty/methodology moat, community, Arabic data | O | open |
| R20 | Vendor free tiers change or disappear | H | M | adapters, no hard dependency on one free tier | I | designed |
