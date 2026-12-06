# Fonts

IBM Plex Sans Arabic, weight 400, two Google Fonts subsets (Latin and Arabic), SIL Open Font License. See `OFL-IBM-Plex.txt`. The Reserved Font Name is Plex. These files are self-hosted. `font-display` is `swap` via `next/font/local`.

Combined size of the two files is under the 120 KB first-view target. Readex Pro and JetBrains Mono are not in the first view so the budget holds. Their licenses stay TO VERIFY when they are added.

The skip-link strings in the locale layout are a temporary pair until the message catalog is wired in T0.10.3. Arabic still needs native-speaker review.

## v4 "Prism Motion" fonts (added 2026-12-06)

- `plus-jakarta-sans-latin-wght-normal.woff2` (Latin subset, variable 200-800) and `readex-pro-arabic-wght-normal.woff2` (Arabic subset, variable 160-700). Both SIL OFL-1.1 (`OFL-Plus-Jakarta-Sans.txt`, `OFL-Readex-Pro.txt`).
- Source: the Fontsource npm packages `@fontsource-variable/plus-jakarta-sans@5.3.0` and `@fontsource-variable/readex-pro@5.3.0` (published 2026-07-19), files copied from the tarballs. The packages are not dependencies. Newer 5.3.1 (2026-12-06) skipped by the 14-day rule.
- Exposed as `--font-jakarta` and `--font-readex`, used by the Tailwind `font-prism` utility. Not applied to the body yet.
- Not included: Readex Pro Latin and Latin-extended subsets (Latin text uses Plus Jakarta). Combined size is about 50 KB.
