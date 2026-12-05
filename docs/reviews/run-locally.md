# Run the app on your computer and open it

For someone who is not a developer. About 15 minutes the first time. Nothing here sends email, spends money or creates an account anywhere. Everything stays on your computer.

## What you need first

- A Mac or Linux computer (on Windows use WSL).
- Node 22.22.1 or newer 22 (not 23). Check: `node --version`.
- pnpm 12.22.0. Check: `pnpm --version`. If missing: `corepack enable`.
- Git, and access to the private repo uthmanmo/seo-geo-platform.
- No Docker needed.

## Steps

1. Get the code: `git clone https://github.com/uthmanmo/seo-geo-platform.git` then `cd seo-geo-platform`.
2. Install: `pnpm install`.
3. Copy the settings file: `cp .env.example .env`. It holds fake development values only.
4. Start the database. Open a terminal window and run `pnpm db:dev`. Leave it open. It prints "embedded postgres ready". (Stop it later with Ctrl-C.)
5. In a second terminal window, set up the tables: `pnpm --filter @seo-geo/db db:migrate`.
6. Build and start the app (second window):
   `cd apps/web`
   `npx next build`
   `npx next start -p 3000`
7. Open a browser at http://localhost:3000/ar (Arabic, right to left) or http://localhost:3000/en (English).

Use `pnpm --filter @seo-geo/web exec next dev` instead of build and start if you want it to reload as the code changes.

## Sign up on your computer

1. Open /ar/signup, fill the form (any fake name, an address like test@example.test, a password of 12 or more characters).
2. No email is sent. The "email" is written as a file. Open the newest file in `apps/web/tmp/mail/` in a browser, and click the verification link inside it (it points to localhost).
3. Sign in at /ar/login, create a workspace on the next screen, and you land on the Today screen.
4. From there: Sites (add a site), Credits, Members, Settings.

The audit crawl is off by default (`AUDIT_CRAWL_ENABLED=false`), so adding a site does not contact the real site.

## Check these as you look

- Right to left layout in Arabic, left to right in English; the language button switches.
- Arabic text reads correctly (compare with `arabic-review.csv`).
- Keyboard: press Tab, you can reach every button and the focus is visible.
- Narrow window (phone width) still works.

## Screenshots

`docs/reviews/screenshots/` holds screenshots taken with headless Chrome from a build of this same code on a throwaway local database, in Arabic (`ar-`) and English (`en-`): landing, login, signup, free-trial, today, sites, credits, members, settings, and `ar-onboarding`.

Honest notes:

- They were taken by a script, not by a person. They do not replace your own check in a real browser.
- The pages look plain: the app has very little styling so far. Styling is not part of what these screenshots prove.
- Not captured: the audit results page, because the crawler is off and no real site may be contacted, so no audit exists to show. English onboarding was not captured (the same demo account had already created its workspace).
- If a step above fails on your machine, send the exact error text.
