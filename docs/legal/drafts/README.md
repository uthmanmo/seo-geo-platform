# Legal drafts (Terms and Privacy)

**Status: DRAFT. Not approved, not published, not legal advice.** `LEGAL_PAGES_APPROVED` stays `false`. Nothing here is linked as approved.

| Language | File                                                                                                                                                                                      | Source                                                                                                                                             |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arabic   | `../owner-draft-2026-12-07-terms-privacy-faq-ar.md` (full owner draft) and `apps/web/content/legal-draft-ar.json` (the subset the site shows, built by `scripts/build-legal-content.mjs`) | The owner's own draft of 2026-12-07. Needs native review and a Saudi lawyer.                                                                       |
| English  | `terms-en-DRAFT.md`, `privacy-en-DRAFT.md`                                                                                                                                                | A faithful English rendering of the same Arabic subset, prepared 2026-12-10. It adds no clause and no claim. It has had no native or legal review. |

Rules for these drafts:

- Where the Arabic subset has a section with no usable text yet (it still needs facts from the owner), the English file keeps the heading and a `[TO FILL BEFORE PUBLICATION]` line. Nobody invents the missing text.
- The English pages are not wired into the website. The site still shows the Arabic subset on `/en/terms` and `/en/privacy` with a draft banner. Wiring English text into the pages is a UI change and waits for the owner.
- Open facts the owner must supply before publishing (operator name and address, hosting and transfer details, subprocessors, retention periods, cookies, plans and billing, contact addresses, governing law) are listed in section "معلومات يجب حسمها قبل النشر" of the Arabic owner draft.
