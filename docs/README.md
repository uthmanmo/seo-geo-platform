# Rasad documentation index

Product name: **Rasad / رصد**. Entry point for the 2026-12-03 documentation set: [instinct-next-prompt.md](instinct-next-prompt.md).

If a document in this set conflicts with [AGENTS.md](../AGENTS.md), [00-master.md](00-master.md), or [p0-spec.md](p0-spec.md), those three win. Record the conflict in the pull request. [ADR-004](adr/ADR-004-multi-tenancy-and-rls.md) and [ADR-005](adr/ADR-005-credit-ledger-math.md) are untouched by the import.

Session state lives in [STATE.md](STATE.md).

## Foundations (already in the repo)

| Doc                          | Role                                                               |
| ---------------------------- | ------------------------------------------------------------------ |
| [00-master.md](00-master.md) | Blueprint. Wins on conflicts.                                      |
| [p0-spec.md](p0-spec.md)     | P0 task list (T0.1–T0.15). Authoritative task names.               |
| [adr/](adr/)                 | ADR-001, ADR-002, ADR-004, ADR-005 (accepted), ADR-007 (proposed). |

## Product — `docs/product/`

| Doc                                                                                    | Role                                                     |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [prd.md](product/prd.md)                                                               | Product requirements.                                    |
| [decisions-2026-12-03.md](product/decisions-2026-12-03.md)                             | Decisions log.                                           |
| [decisions-addendum-2026-12-03.md](product/decisions-addendum-2026-12-03.md)           | Addendum. Wins over the decisions log where they differ. |
| [naming-options.md](product/naming-options.md)                                         | Name confirmation and domain notes.                      |
| [feature-parity-matrix.md](product/feature-parity-matrix.md)                           | Capability comparison.                                   |
| [value-add-differentiation.md](product/value-add-differentiation.md)                   | Differentiation.                                         |
| [roadmap-and-dod.md](product/roadmap-and-dod.md)                                       | Roadmap and definition of done.                          |
| [semrush-lp-teardown-and-trial-spec.md](product/semrush-lp-teardown-and-trial-spec.md) | Trial spec (P1). Limits marked there stay unverified.    |

## Design — `docs/design/`

| Doc                                                                                                                               | Role                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [ui-ux-brand-content-spec-v1-part1.md](design/ui-ux-brand-content-spec-v1-part1.md)                                               | Brand, tokens, motion, a11y, components.                                                      |
| [ui-ux-brand-content-spec-v1-part2.md](design/ui-ux-brand-content-spec-v1-part2.md)                                               | Screens and copy tables.                                                                      |
| [ui-ux-brand-content-spec-v1-part3.md](design/ui-ux-brand-content-spec-v1-part3.md)                                               | Marketing and catalog rules.                                                                  |
| [ui-ux-brand-content-spec-v1-part4-engineering-excellence.md](design/ui-ux-brand-content-spec-v1-part4-engineering-excellence.md) | Gates, budgets, QA rubric §17.                                                                |
| [signature-visual-identity-spec.md](design/signature-visual-identity-spec.md)                                                     | Night Observatory identity. Palette v2 is §12.                                                |
| [color-tokens.css](design/color-tokens.css)                                                                                       | Palette v2 CSS variables. App light; night scene for the marketing hero.                      |
| [motion-and-animation-spec.md](design/motion-and-animation-spec.md)                                                               | Motion tokens and signature animations.                                                       |
| [global-user-copy-system.md](design/global-user-copy-system.md)                                                                   | Copy system. Arabic seed needs native-speaker review.                                         |
| [dashboard-and-admin-control-spec.md](design/dashboard-and-admin-control-spec.md)                                                 | Customer dashboard and super-admin (later phases).                                            |
| [coverage-checklist.md](design/coverage-checklist.md)                                                                             | Coverage checklist.                                                                           |
| [catalog-seed/](design/catalog-seed/)                                                                                             | Message catalogs. `ar/` and `en/` are the P0 seed (541 keys). Other locales are placeholders. |

## Architecture — `docs/architecture/`

| Doc                                                                   | Role                                                 |
| --------------------------------------------------------------------- | ---------------------------------------------------- |
| [system-architecture.md](architecture/system-architecture.md)         | System shape.                                        |
| [tech-stack-decision.md](architecture/tech-stack-decision.md)         | ADR-D01–D14 recommendations.                         |
| [payments-architecture.md](architecture/payments-architecture.md)     | Payment provider shape. No signup.                   |
| [mcp-and-ai-integrations.md](architecture/mcp-and-ai-integrations.md) | Provider registry. Quotas and terms stay unverified. |
| [global-market-and-i18n.md](architecture/global-market-and-i18n.md)   | Markets, privacy notes, locale access (§9).          |

## Security — `docs/security/`

| Doc                                                           | Role                                           |
| ------------------------------------------------------------- | ---------------------------------------------- |
| [security-architecture.md](security/security-architecture.md) | Threat model and the per-task checklist (§16). |

## Build — `docs/build/`

| Doc                                                                      | Role                                            |
| ------------------------------------------------------------------------ | ----------------------------------------------- |
| [engineering-standards-global.md](build/engineering-standards-global.md) | Gates G1–G18 and per-task definition of done.   |
| [build-handbook.md](build/build-handbook.md)                             | How work is built in this repo.                 |
| [build-plan-tasks.md](build/build-plan-tasks.md)                         | UI backlog (T-DOCS, T0.9, T0.10.x, T0.11.x).    |
| [risk-register.md](build/risk-register.md)                               | Risks.                                          |
| [instinct-status-2026-12-03.md](build/instinct-status-2026-12-03.md)     | Status note forwarded with the set. Not a spec. |

## Reading order

Follow the numbered order in [instinct-next-prompt.md](instinct-next-prompt.md). Paths in that file are from the repository root.
