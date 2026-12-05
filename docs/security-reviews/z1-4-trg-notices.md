# Security review: Z1.4 notify-only trigger evaluator

Scope: migration 0017 (`sv_trg_notices`), `packages/db/src/sv-trg.ts`.

## Threat and control

| Threat                                                      | Control                                                                                                        | Negative test                                                                                                                       |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| A trigger switches a provider or spends money               | The evaluator code writes only `sv_trg_notices`. No code path touches bindings, caps, modes, usage or policies | "running an evaluation leaves bindings and usage untouched"; "module contains no statement that writes bindings, usage or policies" |
| A user forges a notice                                      | Insert policy requires no `app.user_id` (job only)                                                             | owner insert gets 42501                                                                                                             |
| A job writes into another workspace                         | Insert policy checks `workspace_id`                                                                            | wrong workspace insert gets 42501                                                                                                   |
| A notice looks like an owner decision when it is a proposal | Check `set_by = 'owner' or provisional`                                                                        | non-provisional assistant notice gets 23514                                                                                         |
| Notice rewritten or removed                                 | Grants: select, insert, update(acknowledged_at) only; no DELETE                                                | update of threshold/observed and delete get 42501                                                                                   |
| A member hides notices                                      | Update policy needs owner or admin                                                                             | member update changes 0 rows                                                                                                        |
| Cross-workspace read                                        | RLS select by workspace                                                                                        | other owner sees 0 rows                                                                                                             |
| Notice flood                                                | Unique per workspace, trigger, category, day                                                                   | repeat insert adds 0                                                                                                                |

## Residual

- Nothing calls the evaluator yet and nothing delivers a notice (no email, no UI). Delivery needs an owner decision on the channel.
- Only TRG-USAGE has a data source. CLIENTS, MRR, QUALITY, RISK need metrics passed in.
- Unset thresholds never fire. No number is invented.
