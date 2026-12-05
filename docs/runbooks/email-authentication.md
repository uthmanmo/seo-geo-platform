# Email authentication (SPF, DKIM, DMARC)

Status: requirements only. Nothing here is configured. Every hostname, selector, and policy value is **TO VERIFY** with the domain owner after a domain is chosen. Do not copy sample records from other products into DNS.

Development does not send mail: `FileEmailProvider` writes messages to `./tmp/mail` (preview with `pnpm email:preview`). Production sends through SMTP (`EMAIL_PROVIDER=smtp`, see `email-setup.md`).

## What must exist before a real domain sends mail

1. **SPF** (`TXT` on the sending domain): authorize only the chosen mail provider's hosts. A provider is not selected yet (P0 spec names Resend or Brevo as candidates; limits are TO VERIFY).
2. **DKIM**: the provider issues a public key. Publish it as a `TXT` record at the selector they assign. Sign outbound mail with that selector.
3. **DMARC** (`_dmarc` `TXT`): start with a monitoring policy (`p=none`) and an aggregate report mailbox the owner controls, then tighten only after reports look right. The policy and the report address are TO VERIFY.
4. **Alignment**: the visible `From` domain (`EMAIL_FROM`) must align with the SPF and DKIM domains. `EMAIL_FROM` is already a validated environment variable.
5. **Digests**: the weekly digest sets `List-Unsubscribe` and `List-Unsubscribe-Post`. The HTTPS endpoint is not implemented yet (no auth backend in this task). Transactional mail does not include an unsubscribe link.

## Checks before the first real send

- Send a message to a mailbox the owner controls and read the raw headers.
- Confirm SPF, DKIM, and DMARC each show a pass, and that the results align with `From`.
- Confirm the HTML part has `dir="rtl"` for Arabic and that the text part is present.
- Confirm no remote images are required to read the message.
- Record the provider name, the selector, and the DMARC policy in this runbook after they are real. Until then they stay blank on purpose.
