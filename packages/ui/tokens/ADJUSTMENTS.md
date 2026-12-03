# Token adjustments (proposed, not silent)

Palette v2 lives in `color.json`. Light values match `docs/design/color-tokens.css` when that file is in the tree (T-DOCS). Two **dark** text colors are not in that CSS file, and the light colors fail WCAG AA on the night backgrounds (`#070A17`, `#0D1226`, `#141A33`):

| Token          | Light (unchanged) | Light on `#070A17` | Dark value used | Why                                   |
| -------------- | ----------------- | ------------------ | --------------- | ------------------------------------- |
| `danger`       | `#B42335`         | 3.04:1             | `#FF6B7D`       | Text on night surfaces needs ≥ 4.5:1. |
| `warning-text` | `#8A5A00`         | 3.33:1             | `#E8B15A`       | Same.                                 |

Othman decided these two dark text colors on 2026-12-03. They are not the light brand colors. The contrast gate fails if either drops below 4.5:1 on night backgrounds.

Night `mist-*` tokens point at the night surfaces. The light mist gradient is a light-theme only scene. The dark CSS replaces it with a night gradient.

`shadow.dark` uses violet-600 `#6D3FD9` (`rgba(109, 63, 217, 0.12)`). Part 1's glow used the older brand hex. That older hex is not a v2 token.

Part 1's palette is superseded by palette v2. The contrast command prints Part 1 pairs that miss AA and does not adopt those hexes.
