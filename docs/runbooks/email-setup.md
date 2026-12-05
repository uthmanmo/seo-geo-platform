# Runbook: connect a real email provider (SMTP)

The app sends production email over SMTP, so any provider that offers SMTP works (no vendor API, no new dependency). Which provider, and its SMTP host, port and login names, are TO VERIFY in that provider's own documentation. Nothing here creates an account or sends mail by itself.

## Variables

| Variable                                 | Value                                    | Notes                                                                                 |
| ---------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `EMAIL_PROVIDER`                         | `smtp`                                   | Production refuses to boot with `file`.                                               |
| `EMAIL_SMTP_HOST`                        | provider's SMTP host                     | TO VERIFY with the provider.                                                          |
| `EMAIL_SMTP_PORT`                        | `465` or `587`                           | TO VERIFY with the provider.                                                          |
| `EMAIL_SMTP_SECURITY`                    | `tls` for 465, `starttls` for 587        | `none` is plaintext: loopback only, refused in production.                            |
| `EMAIL_SMTP_USER`, `EMAIL_SMTP_PASSWORD` | the provider's SMTP login                | Set both or neither. Secret: put it in the host's secret store, never in git or logs. |
| `EMAIL_FROM`                             | a sender address on a domain you control | Must align with SPF and DKIM (`email-authentication.md`).                             |

## Steps (in this order)

1. Create the provider account and verify the sending domain (owner action, outside this repo).
2. Publish SPF, DKIM and DMARC as `email-authentication.md` says.
3. Set the variables above in the environment of the web app (and the worker, when it sends mail).
4. From a machine that has them set, run `pnpm email:test-send you@your-own-mailbox`. It sends one bilingual test message and prints the message id, or the failing SMTP step and reply code (never the password).
5. In the mailbox, read the raw headers: SPF, DKIM and DMARC should pass and align with `From`; the Arabic part should show right to left.
6. Start the app. A bad or missing SMTP variable stops the boot with the variable name, not the value.

## Behaviour to know

- Certificates are always checked (Node defaults). There is no switch to turn that off.
- Credentials are sent only over TLS (or loopback). STARTTLS that the server does not offer is an error, not a silent downgrade.
- A refused recipient or login fails the send with the step and code (for example `rcpt-to (550)`). The auth service decides what the user sees.
- UNVERIFIED: the adapter is tested against a local fake SMTP server (plaintext, PLAIN and LOGIN, refusals). The TLS and STARTTLS upgrade code has not talked to a real server; step 4 is its first real test.
