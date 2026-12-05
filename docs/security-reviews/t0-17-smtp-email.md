# Security review: SMTP email adapter (T0.17)

Scope: `packages/providers/src/smtp-email-provider.ts`, the `EMAIL_SMTP_*` variables in `packages/core/src/env.ts`, `apps/web/lib/email-provider.ts`, `scripts/email-test-send.ts`. Reviewer: the author, not independent.

## Controls

- TLS by default: `tls` (implicit) and `starttls` use Node's certificate checks; no option disables them. `none` is allowed only for a loopback host (constructor) and is refused in production (env schema).
- No downgrade: if STARTTLS is chosen and the server does not offer it, the send fails.
- Credentials: sent only after TLS (or on loopback); user and password must be set together; errors carry the SMTP step and reply code only. The password comes only from the environment and is never logged.
- Header injection: subject, custom header values and names reject line breaks; reserved headers (From, To, Cc, Bcc, Subject, Date, Message-ID, MIME-Version, Content-*) cannot be set by the caller; the recipient must be a valid address (also used in `RCPT TO`); bodies are base64, so a body cannot inject SMTP commands or a lone `.` line.
- Production boot: refuses without `EMAIL_PROVIDER=smtp` plus host, port and security; error text lists variable names, never values.

## Negative tests

Fake SMTP server on loopback: refused recipient (step and 550 reported, nothing delivered), bad greeting, AUTH offered by nobody, a refused login whose error and stack contain neither the user, the password nor their base64 form; plaintext to a non-loopback host rejected; line breaks, reserved headers and bad recipients rejected. Env tests: each missing variable named, half-set credentials, plaintext refused in production.

## Known gaps

- TLS and STARTTLS upgrade paths have not run against a real server (no account may be created from here). First real test: `pnpm email:test-send` per `docs/runbooks/email-setup.md`.
- No retry, queue or bounce handling: a failed send fails the caller. Sends run inline in the request.
- One recipient per message; no attachments; no DKIM signing by the app (the provider signs).
- No per-provider quirks tested (rate limits, AUTH mechanisms other than PLAIN and LOGIN).
