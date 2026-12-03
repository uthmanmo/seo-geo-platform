# Decisions log — 2026-12-03 (Othman t566u: "decide by global standards")
Status: decisions taken by Grok Bot on Othman's instruction; ADRs remain **PROPOSED-with-recommendation** until Othman gives final approval. ADR-004, ADR-005, the ledger and T0.3 are untouched.

| # | Topic | Decision | One-line rationale |
|---|---|---|---|
| 1a | Order | **T-DOCS first**, then T0.10.1 | docs in the repo = single source of truth before code |
| 1b | ADR-D01 web framework | **Next.js (App Router), pinned stable version (TO VERIFY), Node runtime, no experimental flags** | SSR/SSG for marketing SEO + RSC small bundles + largest ecosystem/hiring pool; hosting-neutral |
| 1c | ADR-D06 UI | **Tailwind CSS v4 (TO VERIFY) with CSS-variable tokens + React Aria Components (Adobe) for primitives + Motion for animation** | React Aria has first-class i18n/RTL and WCAG-grade behaviors incl. Arabic locales (TO VERIFY); Radix is the fallback if bundle/DX issues |
| 1d | ADR-D07 i18n | **next-intl (ICU MessageFormat) + Intl APIs; FormatJS CLI tooling for extraction/validation (TO VERIFY)** | native App Router/RSC support, ICU plurals/select/ordinals, type-safe keys |
| 2 | MFA in P0 | **Yes.** TOTP + recovery codes + passkeys (WebAuthn) for everyone; **mandatory for workspace Owner/Admin and all staff**; Editors/Viewers optional (recommended) | aligns with NIST SP 800-63B AAL2 and OWASP ASVS V2 (TO VERIFY sections); owners/admins hold the keys to tenant data, members and billing |
| 2b | MFA enforcement UX | Owner/Admin: enrolment step in onboarding, skippable once ("Remind me later") but **sensitive actions (invites, role changes, API keys, billing, archive, transfer) are blocked until enrolled**; staff: hard-enforced at first login | balances first-value speed (Fogg) with global security norms |
| 3 | Legal entity | **Saudi Arabia.** Direct PSP model by default (we are merchant), KSA provider first (Moyasar / Tap / HyperPay / Stripe availability — TO VERIFY), mada + Apple Pay + STC Pay + cards; ZATCA Fatoora e-invoicing compliant; VAT; PDPL/SDAIA; MoR kept as **option** for non-KSA global tax | local methods + local invoicing compliance are prerequisites for KSA B2B/B2C trust |
| 4 | First GEO engines | **Wave 1: Google Gemini (with Google Search grounding) → OpenAI/ChatGPT (web search) → Perplexity (Sonar).** Wave 2: Google AI Overviews/AI Mode via SERP provider, Microsoft Copilot (access route TO VERIFY), Anthropic Claude (web search). Wave 3: DeepSeek, xAI Grok, Mistral Le Chat, Meta AI (API availability TO VERIFY) | criteria: answer quality + reach (largest audiences, TO VERIFY) + **free today** (Gemini has a free API tier — TO VERIFY terms) + citations returned; detail in mcp-and-ai-integrations.md §6 |
| 5 | Name | **Rasad / رصد confirmed** as product name. Action item (TO VERIFY, Othman approves): trademark search (SAIP in KSA, WIPO Global Brand Database, USPTO/EUIPO), domain availability check (e.g. via the GoDaddy connector's availability tool — read-only; **no purchase**) | name is final for docs/UI; legal clearance before public launch |
| 6 | Global user copy | New `global-user-copy-system.md` + full seed catalog (`catalog-seed/`, 541 keys AR/EN, 8 placeholder locales) | Othman: "user-facing texts must be global" |

## Owner defaults applied (Othman, 2026-12-03, merge authorization)

These rows are the owner's explicit defaults. They extend this log. The addendum still wins where an older row conflicts.

| # | Topic | Decision | One-line rationale |
|---|---|---|---|
| O1 | Dark text | Dark `danger` text is **#FF6B7D**. Dark `warning-text` is **#E8B15A**. Light brand hexes stay #B42335 and #8A5A00. | The light hexes fail WCAG AA on night backgrounds. |
| O2 | Locale order | Saved preference (signed-in `user.locale`, then `NEXT_LOCALE` cookie), then URL, then Accept-Language. Geo is a tie-break only and never forces a language. | Matches the 2026-12-03 addendum and GLB §9.2. |
| O3 | Arabic copy | The Arabic catalog **stays flagged for native-speaker review**. Review does not block P0. | Seed copy is not final until a native speaker signs it. |
| O4 | Motion | **CSS and canvas are accepted for P0.** The Motion package is deferred. | P0 ships without a new animation dependency. |
| O5 | Password length | Minimum **12** stays provisional and **TO VERIFY**. | p0-spec states 12; the final security rule is not closed. |
