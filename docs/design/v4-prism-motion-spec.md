# Rasad: Version 4 "Prism Motion" implementation spec

> Added to the repo 2026-12-06 as a new file, approved by the owner as a design reference. It does not replace the existing design files: conflicts are listed in the PR description. The prototype source is not in the repo. The stack in section 7 is not approved.

Status: prepared only. No repo changes. Build starts only when the user says start.
Reference prototype (not production code): /downloads/m3/index.html?v=4, app.css, app.js. Clips: rasad-v4-landing.mp4, rasad-v4-dash.mp4.

## 1. Locale and direction
- English is the default locale, LTR. Arabic is a full second locale, RTL.
- Set `<html lang dir>` per locale. Use CSS logical properties only (inline-start/end, margin-inline, inset-inline). No left/right.
- Locale switch keeps the current route. Arabic URLs under /ar, English at root.
- Mirror in RTL: sidebar on the right, chart time axis runs right to left, score ring fills counter-direction, marquee scrolls reverse, arrow glyphs flip. URLs and code samples stay LTR (`direction:ltr`).
- Numbers: Latin digits in both locales (matches prototype). Confirm with the user later.

## 2. Fonts (OFL-1.1, self-hosted woff2, `font-display: swap`)
- Latin: Plus Jakarta Sans (variable 200-800). Arabic: Readex Pro (variable 160-700).
- Stack: `'Plus Jakarta Sans','Readex Pro',system-ui,sans-serif`. Arabic glyphs fall through to Readex Pro.
- Sizes: h1 clamp(40px,6.4vw,76px), tracking -0.04em EN, 0 AR; AR line-height 1.25 (h1), 1.7 (body). Body 16px, lead 19px.

## 3. Tokens (light theme)
bg #FFFFFF, fg #0A2540, muted #5B6B80, border #E3E8EF, track #EEF1F6, accent #635BFF, accent-2 #00B8E6, pink #FF80AA, accent-soft rgba(99,91,255,.12), danger #DF1B41, warn #B97A00.
Gradient: 120deg accent to accent-2 (buttons, CTA band, ring: violet, cyan, pink).
Radius: cards 16-18, inputs 10-12, buttons 999. Shadows: card `0 1px 3px rgba(10,37,64,.06), 0 14px 36px rgba(10,37,64,.07)`; hero card `0 30px 80px -20px rgba(10,37,64,.25)`.
Dark theme: not part of v4. Add later only if the user asks.

## 4. Pages
1. Landing: nav, hero (eyebrow, h1 with gradient second line, lead, two CTAs), live audit demo card, check-types marquee, bento of 4 features (2 wide, 2 narrow, GEO card gets gradient border), 3 steps with scroll-filled line, CTA band, footer.
2. Dashboard (audit result): sidebar, header with site chip and Re-run audit, overall ring, trend chart, 3 KPI cards with sparklines, top issues list, SEO/GEO/AEO bars.
3. Pages table: segmented filter (All / Needs fix / Healthy), search, table with score bars. Under 900px the sidebar becomes a bottom tab bar and the Issues and Last scan columns hide.
Later pages (not designed yet): Sites, Credits, Members, Settings, sign-in. Reuse the same components.

## 5. Motion spec (durations in ms, easing cubic-bezier(.2,.7,.2,1) unless noted)
- Scroll reveal: opacity 0 to 1, translateY 26 to 0, blur 6 to 0, 800, stagger 80 per item, trigger at 18% visible, once.
- Headline: per-word reveal 800, 70 stagger, 150 start delay. Gradient words shift background-position 6000 alternate infinite.
- Hero demo loop: type URL 75 per char, button press 180, progress 3600, status text changes every 900, ring 1700 with count-up, bars 1300, issue rows 260 apart, hold 4200, reset. Loop pauses off-screen in production.
- Product card tilt: rotateX 14deg to 0 across the first 300px of scroll.
- Buttons: shine sweep 700 on hover, scale .96 on press, magnetic pull up to about 18% of offset (pointer devices only).
- Cards: lift 6px and cursor-following radial glow on hover.
- Chart: line draw 2000, area fade 1200 after 800, hover crosshair, dot and value tooltip.
- Table rows: stagger 50, filter pill slides 350.
- Route change: View Transitions, old out 280, new in 450. Fallback: instant swap.
- Scroll progress bar at top, 2px, gradient.
- prefers-reduced-motion: no animation, no tilt, no parallax, final states shown immediately, marquee static. Pause all loops when the tab is hidden.

## 6. Data and content rules (project rules)
- Every number in demo or mock UI carries an "Illustrative data" badge and must never ship as real data. Real screens read real audit data only.
- No testimonials, no customer logos, no invented stats in marketing copy.
- Copy in EN and AR is in app.js of the prototype; the Arabic copy needs a native review pass before launch.

## 7. Suggested stack for the build (decision still open: the user has not approved the migration)
- Tailwind v4 + shadcn/ui (MIT, official RTL docs) + Motion (MIT) + Recharts (MIT) + cmdk (MIT). Lucide icons replace the placeholder squares.
- Prototype animations are plain CSS/JS and can be ported 1:1; Motion would replace the hand-written reveal, count-up and route transition code.
- Dependency rules apply: exact pins, nothing under 14 days old, report maintainers and install scripts. Licenses still to verify at install time: Radix, Tailwind, Sonner, Lucide (the GitHub API showed NOASSERTION for Lucide).
- Accessibility: visible focus rings, contrast of muted #5B6B80 on white is 5.4:1 (computed, passes AA for body text), badges not color-only, keyboard access for the segmented filter and chart tooltip.

## 8. Known gaps in the prototype
Placeholder square icons, no dark theme, no mobile video, Arabic motion not recorded, Safari and Firefox untested, no empty or error states beyond "No pages match".

## 9. Build order proposal (starts only on the user's go)
1. Tokens, fonts, layout shell, EN/AR switch. 2. Landing. 3. Dashboard with real data wiring. 4. Pages table. 5. Motion polish and reduced-motion QA. 6. RTL and mobile QA at 390 and 1440.
