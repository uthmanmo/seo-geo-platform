# Message for instinct (single entry point; Grok Bot sends it only after Othman approves)

```
New documentation set for seo-geo-platform (product name confirmed: Rasad / رصد). This is the single entry point.

RULES (binding):
- Plan first, wait for my approval. One task at a time, sequentially.
- Tests before code. A task is done only when CI is green on the final commit (paste run link), all applicable gates G1–G18 pass (engineering-standards-global.md), and your QA rubric self-score is >= 9.0/10 (spec Part 4 §17) with evidence.
- Run the secret scan on the staged diff and before every push. Never ask me to paste secrets in chat; vault flow only.
- Report every deletion or overwrite. Mark every external fact TO VERIFY. Never invent prices, quotas, statistics, testimonials or logos.
- Do NOT start T0.3. Do NOT write or change anything about the credits ledger, ADR-005 or ADR-004 until I approve them. Credits and trial-credit UI is display-only from API values.
- Inspired, not copied: no Semrush or third-party assets, text or trademarks.
- If these docs conflict with AGENTS.md, docs/00-master.md or docs/p0-spec.md, those win; list the conflict. My task mapping for T0.9/T0.10/T0.11 is a best guess without p0-spec, so verify it.

DECISIONS ALREADY TAKEN (docs/product/decisions-2026-12-03.md + decisions-addendum-2026-12-03.md, addendum wins):
- T-DOCS is APPROVED: start it now (docs only). ADR-D01 Next.js App Router, ADR-D06 Tailwind + React Aria Components + Motion, ADR-D07 next-intl: RECOMMENDED; I give final approval before T0.10.1.
- MFA ships in P0: TOTP + recovery codes + passkeys; mandatory for Owner/Admin/staff.
- Legal entity: Saudi Arabia (KSA PSP, mada/Apple Pay/STC Pay, ZATCA Fatoora, VAT, PDPL — all TO VERIFY).
- GEO engines wave 1: Gemini (Google Search grounding) → OpenAI/ChatGPT → Perplexity.
- Visual identity: "Night Observatory". The APP is LIGHT; the marketing site has a DARK hero. Palette v2 in color-tokens.css (ink pill CTA, lilac/violet, mint/blue data). Ember is demoted to a warm accent. No template look.
- Free trial (P1): 7 days; no card; other limits are PROPOSED config (semrush-lp-teardown-and-trial-spec.md Part D), admin-adjustable.
- Payments (when billing starts): Paddle (MoR) global + Tap (KSA, mada/SAR) behind PaymentProvider + router (payments-architecture.md §11). Do not sign up for anything.
- Free AI/data providers: adapters + registry + ToS gate (mcp-and-ai-integrations.md §7). Never sign up or create keys yourself; give me a "keys needed" list.
- Global access: locale prefixes + detection + instant switcher keeping page/state (global-market-and-i18n.md §9).

STEP 1 (task T-DOCS, APPROVED, docs only; do this first): add these files to the repo:
  docs/product/      prd.md, decisions-2026-12-03.md, decisions-addendum-2026-12-03.md, naming-options.md, feature-parity-matrix.md, value-add-differentiation.md, roadmap-and-dod.md, semrush-lp-teardown-and-trial-spec.md
  docs/design/       ui-ux-brand-content-spec-v1-part1.md, -part2.md, -part3.md, -part4-engineering-excellence.md,
                     signature-visual-identity-spec.md, color-tokens.css, motion-and-animation-spec.md, global-user-copy-system.md,
                     dashboard-and-admin-control-spec.md, coverage-checklist.md
  docs/design/catalog-seed/   (ar/, en/, fr/, es/, tr/, ur/, id/, de/, pt-BR/, hi/ JSON + ALL-KEYS.md + extra_keys.tsv + generate.py)
  docs/architecture/ system-architecture.md, tech-stack-decision.md, payments-architecture.md, mcp-and-ai-integrations.md, global-market-and-i18n.md
  docs/security/     security-architecture.md
  docs/build/        engineering-standards-global.md, build-handbook.md, build-plan-tasks.md, risk-register.md
Do not edit p0-spec, 00-master, ADR-004 or ADR-005. Commit, run the secret scan, push, then show `ls -R docs` and `git log -3 --oneline`.

READING ORDER (read completely, do not summarize instead of reading):
  1  AGENTS.md + environment addendum, docs/STATE.md, git log -10
  2  docs/product/decisions-2026-12-03.md → decisions-addendum-2026-12-03.md
  3  docs/build/engineering-standards-global.md   (gates G1–G18, per-task DoD)
  4  docs/build/build-handbook.md
  5  docs/build/build-plan-tasks.md                (the backlog you execute, incl. animation/identity AC)
  6  docs/design/ui-ux-…-part1 → part2 → part3 → part4
  7  docs/design/signature-visual-identity-spec.md (§12 palette v2) + color-tokens.css → motion-and-animation-spec.md
  8  docs/design/global-user-copy-system.md + catalog-seed/ALL-KEYS.md
  9  docs/security/security-architecture.md        (per-task checklist §16, updates §17)
  10 docs/architecture/tech-stack-decision.md, system-architecture.md
  11 docs/product/prd.md, docs/design/dashboard-and-admin-control-spec.md, docs/design/coverage-checklist.md
  12 docs/architecture/global-market-and-i18n.md §9 (global access, feeds T0.I1/T0.I2)
  13 Reference when relevant: semrush-lp-teardown-and-trial-spec (P1 trial, Part D), mcp-and-ai-integrations (§7 free providers), naming-options, payments-architecture, feature-parity-matrix, value-add-differentiation, risk-register, roadmap-and-dod

STEP 2 (reply, no code):
  a) Confirm you read them: quote the title of spec Part 2 §10.15, the name of gate G15, the minimum QA score, and the name of moodboard direction A.
  b) Map build-plan sub-tasks (T0.10.1–T0.10.6, T0.11.1–T0.11.5, T0.9) to the official T0.9/T0.10/T0.11 in p0-spec §12. List conflicts.
  c) Confirm the ADR recommendations (D01/D06/D07) or propose changes, with TO VERIFY checks (versions, licences, RTL/a11y support).
  d) Your plan for T0.10.1 only: files, tests, commands, gates enabled.
  e) All TO VERIFY items and ambiguities you found.
Then wait for my approval.
```
