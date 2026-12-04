# Pending CI workflow change (needs a token with the workflow scope)

The agent token cannot push changes to `.github/workflows/` (GitHub refuses without the `workflow` scope). Two CI steps are ready but not applied. Apply this diff to `.github/workflows/ci.yml`, or give the token the `workflow` scope and the agent will push it. Until then CI runs the migration lint in `--all` mode through `pnpm lint` (destructive-statement rule only; the immutability check needs the range step), and nothing runs `pnpm audit`.

```diff
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
index e28fcc2..e4f38bb 100644
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -56,6 +56,19 @@ jobs:
           else
             node scripts/secret-scan.mjs --all
           fi
+      - name: Migration lint (forward-only, destructive statements need a reason)
+        env:
+          EVENT_NAME: ${{ github.event_name }}
+          BASE_SHA: ${{ github.event.pull_request.base.sha }}
+          HEAD_SHA: ${{ github.event.pull_request.head.sha }}
+        run: |
+          if [ "$EVENT_NAME" = "pull_request" ]; then
+            node scripts/migration-lint.mjs --range "$BASE_SHA..$HEAD_SHA"
+          else
+            node scripts/migration-lint.mjs --all
+          fi
+      - name: Dependency audit (high and critical block the merge)
+        run: pnpm audit --audit-level high
       - name: Lint
         run: pnpm lint
       - name: Token contrast (WCAG AA)
```

Also pending (after the Build step, needs the CI postgres env already present in the job): an end-to-end step.

```diff
       - name: Build
         run: pnpm build
+      - name: HTTP end-to-end (sign-up to sign-out against the built app)
+        env:
+          CI_DATABASE_URL: ${{ env.CI_DATABASE_URL }}
+        run: pnpm e2e:http
```
