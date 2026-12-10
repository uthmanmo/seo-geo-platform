# Bilingual legal page review checklist

`apps/web/content/legal-review-draft.json` supplies review text to the Terms, Privacy and Contact routes in Arabic and English. It is written from the owner draft and current preview state, not a final translation or an approval to open sign-ups. The original owner source and generated historical subset remain unchanged. The crawler page still says the crawler is off and has no new claims.

Before publication, review both languages and replace the pending descriptions with confirmed values:

- Operator and controller: registered legal name, address, registration, effective date and which language controls.
- Official support, legal, privacy/rights and security channels, who monitors them and what a request should include. Never ask for passwords or sign-in codes.
- Confirm whether cookie and session descriptions match the target production configuration. Confirm processors, purposes, regions and transfer safeguards against that configuration.
- Verify the actual data export path and deletion workflow, account closure, retention and backups. Do not turn policy targets into operating promises without implementation evidence. See ADR-011 and its implementation gates.
- Confirm the applicable legal bases and rights, complaint routes, jurisdiction, liability and protections that cannot be waived. Obtain counsel review in the intended markets.
- If billing is introduced, verify checkout, renewal, credits, cancellation and refunds before describing them as available.
- Get native Arabic and legal review; keep `LEGAL_PAGES_APPROVED` disabled and public sign-up paused until the owner separately approves release. This draft must not be presented as effective terms or evidence of compliance.
