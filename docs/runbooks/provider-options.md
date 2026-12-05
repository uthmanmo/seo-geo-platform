# Email and hosting options (for the owner to choose)

Status: research notes, read from each vendor's public page on 2026-12-05. Prices and limits change: check again at sign-up. Nothing was signed up for and nothing was sent. The choice needs the owner's account or payment, so it is his. Rows marked UNVERIFIED were not found on the pages read.

What the app needs (from `deploy-checklist.md`): for email, an SMTP login over TLS (port 465) or STARTTLS (587) and a sender domain with SPF, DKIM and DMARC. For hosting, a place that runs the Docker image three ways (`web`, `worker`, `release`) plus PostgreSQL 18 with the `citext`, `pg_trgm`, `pgcrypto` and `uuid-ossp` extensions and ICU.

## Email (SMTP)

| Option     | Free tier                                               | Paid                                                                 | SMTP                                                   | Source                                                                   |
| ---------- | ------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------ |
| Resend     | 3,000 emails/month, and 100 emails/day on the Free plan | Pro $20/month for 50,000 emails                                      | Yes: `smtp.resend.com`, ports 25, 465, 587, 2465, 2587 | https://resend.com/pricing , https://resend.com/docs/send-with-smtp      |
| Brevo      | Free forever, 300 emails/day, no card                   | Standard from $18/month (page shows 5,000 emails/month as the start) | Yes (free SMTP server page)                            | https://www.brevo.com/pricing/ , https://www.brevo.com/free-smtp-server/ |
| SMTP2GO    | Free plan, up to 1,000 emails/month                     | Plans from $15/month, 10,000 emails/month                            | Yes (by name)                                          | https://www.smtp2go.com/pricing/                                         |
| Amazon SES | No free tier on the pricing page read                   | $0.10 per 1,000 emails outbound                                      | Yes: SMTP interface, API or SDK                        | https://aws.amazon.com/ses/pricing/                                      |

Notes:

- All four mention sender-domain verification as normal practice. UNVERIFIED: the exact DNS records and whether the free plans allow a custom sender domain.
- Sign-up volume is small at first (verification and reset emails), so the daily limits of the free tiers (Resend 100/day, Brevo 300/day) matter more than the monthly numbers.
- UNVERIFIED: deliverability to Gulf mailbox providers, data location, and whether any of them blocks accounts that send auth emails from a new domain.
- The app side is ready for any of them: `EMAIL_PROVIDER=smtp` plus the `EMAIL_SMTP_*` variables, and `pnpm email:test-send` to check.

## Hosting

| Option        | What it is                                               | Price read                                                                                                                          | Fits the app                                                                                                     | Source                             |
| ------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Hetzner Cloud | Virtual servers. You run Docker and PostgreSQL yourself. | Plans shown from about € 5.49 to € 36.99 per month, excl. VAT. UNVERIFIED which plan is which size.                                 | Full control, runs any image. You own backups (`scripts/ops`), updates and security.                             | https://www.hetzner.com/cloud/     |
| Fly.io        | Runs containers as Machines in regions you pick.         | `shared-cpu-1x` 512 MB $3.69/month, 1 GB $6.70/month, volume $0.15/GB/month. Managed Postgres pricing was not captured: UNVERIFIED. | Container image fits. UNVERIFIED: Postgres 18 and the four extensions on its managed database.                   | https://fly.io/docs/about/pricing/ |
| Render        | Managed web services and workers.                        | Hobby $0/month + compute, Pro $25/month + compute. Compute and database prices not captured: UNVERIFIED.                            | Container, background worker and managed Postgres exist as products. UNVERIFIED: Postgres 18 and the extensions. | https://render.com/pricing         |

Notes:

- Latency from Saudi Arabia, and regions near the Gulf, were not checked: UNVERIFIED.
- Whichever host is chosen, three things must be checked on the real database before the first deploy: PostgreSQL major version 18, the four extensions, and which login can run the first migration (`deploy-checklist.md`, section 2).
- Cost of a running app with a worker and a database is not computed here: it needs the chosen size, so it would be a guess.
