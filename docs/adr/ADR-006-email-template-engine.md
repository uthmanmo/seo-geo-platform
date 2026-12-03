# ADR-006: Email template engine

Status: ACCEPTED for P0 development previews. Production sending is still blocked (no provider is configured; see ADR notes below).

## Context

P0 spec T0.9 asks for Arabic and English email templates behind `EmailProvider`. The environment addendum replaced Mailpit with `FileEmailProvider`, which writes HTML files under `./tmp/mail`. The build plan leaves the template engine as TO DECIDE between React Email and MJML.

## Decision

Templates are dependency-free TypeScript functions in `packages/providers/src/email/templates`. Each function returns a subject, a full HTML document, a plain-text part, and (for the digest) list-unsubscribe headers. `scripts/render-emails.ts` writes samples through `FileEmailProvider`.

HTML is a single table layout with `lang` and `dir` on `<html>` and on the root table. Colors are inlined from the light palette. There are no remote images. Links are absolute and must stay on the `appUrl` origin. User-supplied invite text is escaped, whitespace-collapsed, and limited to 500 characters.

Copy for the nine P0 templates is the email catalog seed (`ar` / `en`). The lockout footnote comes from the email spec (Part 3 §13.4) because the seed has no footnote for that message. Arabic copy needs native-speaker review.

## Consequences

- No React or MJML dependency in this task. A later task can swap the renderer behind the same `RenderedEmail` result if a visual editor becomes worth the dependency.
- Email clients often ignore CSS logical properties. Direction is set with the `dir` attribute. This is a deliberate exception to the app rule that new UI CSS uses logical properties only.
- Numerals in these templates are Latin digits. Locale digits arrive with the i18n task.
- The legal postal address is omitted. It is TO VERIFY and must be supplied from configuration before any real send. Do not invent one.
- SPF, DKIM, and DMARC are documented in `docs/runbooks/email-authentication.md`. No DNS records are invented here. The domain is not chosen yet.

## Alternatives

- React Email: familiar components, extra React dependency before the app exists.
- MJML: strong client compatibility, a compiler dependency and a second markup language.
- Production ESP (Resend or Brevo, named in the P0 spec): behind `EmailProvider` later. Not added now. Limits and pricing stay TO VERIFY. The env schema already refuses to boot in production with the file provider.
