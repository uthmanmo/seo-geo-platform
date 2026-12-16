# Arabic review sheet

For the native-speaker review. Arabic copy is still marked as needing review (`ARABIC_NEEDS_NATIVE_REVIEW` is `true` and a test keeps it so). Rows the owner approved are marked `ok` with the date and message source in their notes. On 2026-12-16 he approved the 190 rows still marked `pending owner review` in one batch (Telegram, relayed by main); that was a batch approval, not a line-by-line proofread. The flag stays `true` until the review is complete.

## The sheet: `arabic-review.csv`

Open it in Excel, Numbers or Google Sheets (UTF-8, it opens correctly). 1,244 rows, one per string.

| Column           | Meaning                                                                                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id               | Row number.                                                                                                                                                                     |
| source           | `catalog` (1,179 interface strings), `email` (59 email template strings), `code` (hardcoded in code), `legal` (draft legal pages).                                              |
| key              | The name of the string in the code. Do not change it.                                                                                                                           |
| english          | The English text, next to the Arabic.                                                                                                                                           |
| arabic_now       | The Arabic text today.                                                                                                                                                          |
| where_it_appears | The screen or area, from the key name. `not used by any screen yet` means the string is in the catalog but no screen calls it yet (423 rows). They are ready for later screens. |
| verdict          | Fill in: `ok` or `change`.                                                                                                                                                      |
| corrected_arabic | If `change`, write the new Arabic here.                                                                                                                                         |
| notes            | Anything else.                                                                                                                                                                  |

Placeholders like `{seconds}` or `{name}` are filled in by the app. Keep them exactly as written, in the same spelling.

Language names and the brand: the brand name is "رصد" (English side "Rasad"). The language name "العربية" and the command palette text "إضافة موقع" are in the code, not the catalog. They are listed in the CSV with source `code`.

## Arabic word lists used by the checks

These are not interface text. The audit uses them to read other people's pages. They are provisional proposals and need your review. If a word is wrong or missing, write it here or in the CSV notes.

### Question words (`packages/core/src/aeo-onpage.ts`)

ما، ماذا، كيف، لماذا، هل، متى، أين، اين، كم، من، أي، اي

### "What is" openings (same file)

ما هو، ما هي، ما هم، ما معنى، ماذا يعني

### Definition markers: words that show a sentence is a definition (same file)

هو، هي، هم، يعني، تعني، يُقصد، يقصد، عبارة عن

### Link words for the trust check (`packages/core/src/eeat-signals.ts`)

| Page kind | Arabic words                 | English words          |
| --------- | ---------------------------- | ---------------------- |
| About     | من نحن، عن الشركة، عنا، نبذة | about                  |
| Contact   | اتصل، تواصل                  | contact                |
| Policy    | الخصوصية، الشروط، سياسة      | privacy, terms, policy |

## Not part of the review

`packages/db/src/capabilities.ts` contains Arabic words, but they are test strings used to check that the database sorts and matches Arabic correctly. They are never shown to users.
