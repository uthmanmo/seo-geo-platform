# WO-X14: main branch protection snapshot

Read-only review, 2026-12-12 11:51 Asia/Riyadh. GitHub returned `main` as protected at `3aa9aa9cca7460fe504c992723a4f506b96e92b5`. The [active default-branch ruleset](https://github.com/uthmanmo/seo-geo-platform/rules/28686966) is `protect-main`; the legacy branch protection response by itself did not list required checks. Check the effective ruleset before concluding a branch is unprotected.

| Check                                  | Verified state                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Require a pull request                 | Active ruleset requires it.                                                                                         |
| Block branch deletion and force pushes | Both rules are active.                                                                                              |
| Required CI                            | `checks` is required, scoped to its configured integration. `browser-e2e` runs but is not required by this ruleset. |
| Require branch to be up to date        | Off.                                                                                                                |
| Require conversation resolution        | Off.                                                                                                                |

The latest reviewed PR head, `cc6766b90427f2a42b640fc4ca540032e21eea2d`, had successful GitHub Actions runs for [checks](https://github.com/uthmanmo/seo-geo-platform/actions/runs/48953735690/job/150566749293) and [browser-e2e](https://github.com/uthmanmo/seo-geo-platform/actions/runs/48953735690/job/150566749049). The repository's own exact-head merge checklist remains stricter than these current settings: it requires both successful jobs and verifies mergeability. This snapshot does not prove how GitHub would handle an attempted merge with a red or missing job. No such attempt was made.

Owner-only follow-up: review adding `browser-e2e` alongside `checks` from GitHub Actions in the existing ruleset; decide whether to require conversation resolution and an up-to-date branch. Preserve the merge-commit workflow. After any approved change, inspect the effective rules and verify the expected CI contexts on a test PR without merging anything that fails. See [GitHub's required checks guide](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks).

No setting, workflow, plan or account was changed.
