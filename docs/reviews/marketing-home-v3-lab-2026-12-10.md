# Marketing home v3: local production-build checks

Measured on Dec 10, 2026 against loopback, with Lighthouse 12.8.2 mobile simulation and Chrome. These are lab scores, not user field measurements. No production or preview deployment was involved.

| Build                 | Locale | Performance | Accessibility |    LCP | CLS |
| --------------------- | ------ | ----------: | ------------: | -----: | --: |
| Before v3 (`d241257`) | EN     |          94 |           100 | 3.05 s |   0 |
| Before v3 (`d241257`) | AR     |          92 |           100 | 3.19 s |   0 |
| Slice 7 (`48e1995`)   | EN     |          86 |            96 | 2.93 s |   0 |
| Slice 7 (`48e1995`)   | AR     |          91 |            96 | 3.33 s |   0 |
| With slice 8          | EN     |          90 |           100 | 3.07 s |   0 |
| With slice 8          | AR     |          93 |           100 | 3.05 s |   0 |

Slice 8 fixes Lighthouse's hero-label contrast finding and stops preloading two optional font faces the home page does not use. The two IBM Plex faces remain. On the measured pages, the two optional WOFF2 requests totalled about 49.6 KiB of transfer. The observed LCP elements were static hero text. A second run scored EN 93 and AR 92 for performance, with accessibility 100 and CLS 0 in both locales. The Lighthouse performance and accessibility targets (90) and CLS target (<0.1) were met in the measured slice 8 run, while the separate 2.5 s LCP goal was not met in this simulation.

The initial external scripts in the response (13 unique script URLs per locale, compressed separately with gzip) totalled 261,966 bytes before v3 and 266,740 bytes with slices 7 and 8. The increment is 4,774 bytes (4.7 KiB), below the 30 KB incremental budget. This excludes inline HTML/Flight scripts and chunks fetched after user action or viewport entry. The older 100 KB absolute initial-JS target remains unmet and was already unmet before v3. There are no added runtime dependencies in slice 8.

The Playwright home and pricing tests passed on EN and AR, desktop and mobile, in both themes. The shared token check covers 61 pairs. Lighthouse's accessibility score is not a claim of complete WCAG compliance.
