# Signature Visual Identity Spec — "The Observatory" (programming-ready)
Draft 2026-12-03 (Othman t570u: "not a traditional/template SaaS look; distinctive, professional, striking, memorable"). **This document overrides generic patterns** in Part 1–3 wherever they would produce a template look. Tokens, a11y (WCAG 2.2 AA), performance budgets (Part 4 §15.3), RTL-first and reduced-motion rules (motion-and-animation-spec.md) still apply and are non-negotiable. It is inspired by best-in-class products (Semrush included) but nothing is copied: no Semrush or other third-party logos, trademarks, text, illustrations, layouts or assets.

## 1. Creative concept: «رصد» = The Observatory of Search & AI
Rasad means watching, observing, monitoring. The classical Arab astronomical observatories (مرصد) and the astrolabe (الأسطرلاب) are the metaphor. **Your brand is a star, and search engines and AI answer engines are constellations around it.** The product shows where your star shines, where it's dim, and how to make it brighter.
- **Signature hero visual: "The Living Sky."** A dark, deep-space observatory field (Canvas 2D). A radar/astrolabe ring sweeps, and each AI engine and search surface is a **constellation node** (Google, Maps, AI answers, …, labelled with text, no third-party logos). The user's brand is the central star. The sweep "observes" each node; when your brand is mentioned/cited, a light thread connects node → star. Data-driven: on the marketing page it plays a scripted, clearly labelled illustrative demo ("Illustration"); in the app it uses **real** data.
- **Astrolabe geometry:** concentric rings, tick marks with Arabic-Indic and Latin degree labels, an alidade (pointer) that becomes the sweep. Ring segments double as **data rings** (score rings, share-of-voice arcs).
- **Calligraphic-geometric motif (tasteful):** an 8-point star (khatam) lattice and kufic-inspired square geometry, used only as **ultra-low-contrast background textures** (≤ 6% opacity), section dividers and empty-state frames. Never on text, never as decoration overload, and never religious calligraphy or verses. The wordmark «رصد» is custom-drawn geometric kufic-inspired lettering (commission or draw; licence clean) paired with a Latin "Rasad" wordmark.

## 2. Three moodboard directions (choose one; recommendation at the end)

| | A. **Night Observatory** (recommended) | B. **Desert Signal** | C. **Paper Astrolabe** |
|---|---|---|---|
| Feel | deep indigo night sky, luminous data, precise instruments | warm sand + sunset ember on charcoal, energetic, conversion-hot | editorial ivory paper, ink, brass instrument lines, calm luxury |
| Backgrounds | `#070A17` night, `#0D1226` deep, light mode `#F6F7FB` | `#121110` charcoal, light `#FBF7F1` sand-white | `#F5F1E8` ivory, dark `#14130F` ink |
| Primary action | Ember `#FF8A3D` (dark) / `#C2410C` (light) | Ember `#FF7A2E` / `#B93D0A` | Ink-blue `#1F3A8A` / `#7FA6FF` |
| Signature accent | Starlight aqua `#22D3C5`, Aurora violet `#7C5CFF` | Dune gold `#E9B44C`, oasis teal `#14B8A6` | Brass `#B08D57`, vermilion `#D2462B` |
| Texture | star-field + astrolabe rings | dune contour lines | engraved line-art, paper grain |
| Typography | Readex Pro display oversized, IBM Plex Sans Arabic UI | same, heavier weights | add an Arabic serif/naskh display (e.g. Amiri/Noto Naskh — licence TO VERIFY) |
| Risk | dark-heavy; must ship an equally polished light mode | can feel "promo"; needs restraint | less "data-tech", slower to read as SEO product |

**Recommendation: A, "Night Observatory"**, with B's Ember as the conversion action color (already the Signal theme in semrush-lp-teardown-and-trial-spec.md Part B). It's the most ownable link to the name «رصد», data glows naturally on dark, and Ember gives the warm, conversion-focused energy Othman likes. C is kept for printed/PDF reports (editorial look for clients).
Contrast: every pair must pass gate G8. Values for A's dark mode reuse already-computed pairs (Signal theme) where possible, and new pairs (e.g. starlight on `#070A17`) are checked in T1.V1.

## 3. Color story (direction A)
- **Night (60%)**: `#070A17` / `#0D1226` / `#141A33`, the observatory sky (dark mode default for app shell is TO DECIDE; marketing hero is always night).
- **Instrument neutrals (25%)**: `#E8ECF8` text, `#9AA3C7` muted, `#2A3363` hairlines, as astrolabe engraving.
- **Ember (≤ 5%)**: the single primary action + "your brand star" core.
- **Starlight & Aurora (10%)**: aqua `#22D3C5` = observed/positive, violet `#7C5CFF` = AI/GEO, coral `#FF7A6B` = attention. Gradients only as **light** (glows, threads, sweep trails), never as flat card fills or text backgrounds.
- Light mode: "Daylight observatory": `#F6F7FB` bg, white surfaces, ink text `#12162B`, same accents at AA-safe shades (Part 1 light tokens + Signal).
Token mapping: new semantic aliases in `packages/ui/tokens/themes/observatory.json`: `--sky-0..3`, `--instrument-line`, `--star-core` (= action), `--signal-observed` (= aqua), `--signal-ai` (= violet), `--signal-attention` (= coral). Components keep using Part 1 semantic names, which map to these.

## 4. Typography as a hero
- **Oversized Arabic display:** hero H1 in Readex Pro, fluid `clamp(2.5rem, 6vw, 5.5rem)`, tight but legible line-height (1.15 for Arabic display; test descenders). Key numbers (scores, mention rates) are set even larger as **data-as-hero** (`clamp(3rem, 9vw, 7rem)`, tabular).
- **Bilingual lockups:** Arabic headline + small Latin echo line (or vice versa in EN), aligned to the reading start. Never mirror-justify both.
- Kashida/tatweel **never** used for justification (breaks search/copy). Letter-spacing never applied to Arabic.
- Section labels: small caps-like Latin (letter-spaced) / Arabic medium weight with a ring-tick glyph prefix.

## 5. Non-template layouts
- **Asymmetric 12-col grid** with a "focal column": the hero places text in 5 cols at the inline-start and the Living Sky bleeding off the inline-end edge (mirrors in RTL).
- **Bento/modular dashboards:** the Today and site Overview pages use a bento grid of unequal tiles (1×1, 2×1, 2×2), with one **hero tile** per page (the most important number or the GEO sky) at 2×2. Tile sizes come from priority, not uniformity.
- **Data-as-hero:** every report page opens with one big number + a one-sentence meaning + the next action, not a row of equal stat cards.
- **Instrument panels:** filters and controls look like instrument bezels (ring-segment toggles, tick-mark sliders) while keeping native semantics (React Aria).
- **Editorial marketing pages:** long-form scroll scenes (see §7), alternating full-bleed night scenes and light editorial sections; captions on the inline side; numbered chapters («١ · المشكلة» / "01 · The problem").
- **Breakpoints:** bento collapses to a priority-ordered single column on mobile; the hero tile stays first. The Living Sky becomes a compact half-ring at the top on phones.

## 6. Iconography & illustration language
- **Icons:** custom set on a 24 px grid, 1.5 px stroke, rounded joins, built from circles, arcs and ticks (astrolabe DNA). Start from Lucide (ISC licence, TO VERIFY) for generic glyphs and draw ~30 custom signature icons: GEO, citation, prompt, engine node, crawl, schema, mention, variance, star, observatory, report, etc. Directional icons mirror in RTL.
- **Illustrations:** no stock and no people clip-art. Line-art instrument scenes (astrolabe, telescope, orbit paths, constellation maps), drawn as SVG/Rive with the night palette and starlight accents. Empty states are **"unobserved sky"** scenes with character:

| Empty state | Scene | EN line | AR line |
|---|---|---|---|
| No sites | an empty observatory dome opening | Your sky is empty. Add a site to start observing. | سماؤك خالية. أضِف موقعاً لنبدأ الرصد. |
| No AI mentions yet | a dim star with constellations around | No AI answers mention you yet. Here's how to change that. | لم تذكرك إجابات الذكاء الاصطناعي بعد. إليك كيف تغيّر ذلك. |
| No issues | a clear sky with one bright star | Clear skies. No issues found in this crawl. | سماء صافية. لم نجد مشكلات في هذا الفحص. |
| No notifications | a quiet telescope | All quiet in the observatory. | كل شيء هادئ في المرصد. |
| Search no results | telescope pointing at empty space | Nothing in view for "{query}". | لا شيء في مجال الرؤية لـ«{query}». |
| Offline | a cloud over the dome | Clouds over the observatory. We'll reconnect automatically. | غيوم فوق المرصد. سنعيد الاتصال تلقائياً. |

(Keys added to the catalog under `empty.*`; native review required for metaphors. If reviewers find a metaphor unclear in Arabic, fall back to plain copy.)

## 7. Signature interactions

| # | Interaction | Spec | Fallback (lite/reduced) |
|---|---|---|---|
| X1 | **Cursor-aware sky** | on pointer devices, the star-field parallax shifts ≤ 6 px toward the cursor and the nearest constellation node brightens with a label; on touch, a tilt/scroll-linked shift instead (no device-orientation permission prompt) | static |
| X2 | **Scroll-linked scenes** (home, free-trial) | Scene 1 the sky observes → Scene 2 "your star is dim in AI answers" (illustrative) → Scene 3 fixes light the threads → Scene 4 report; CSS scroll-driven animations with IntersectionObserver fallback | each scene shown as a static frame |
| X3 | **Live GEO pulse** (app) | when a GEO run finishes, the brand star emits one pulse per engine that mentioned you; the thread thickness equals the mention rate; hover shows "mentioned in k of N runs" | numbers + text |
| X4 | **Astrolabe command palette** | ⌘K opens a palette whose header ring rotates to the selected result group; results feel "dialed in" | standard palette |
| X5 | **Score ring as instrument** | rings have tick marks; on hover the alidade pointer shows the exact value and the previous value | text value |
| X6 | **Bento focus** | clicking a tile expands it into a detail view via a View Transitions morph | instant navigation |
| X7 | **Delight moments (sound-free)** | first audit complete: the dome "opens" (Rive, ≤ 1.2 s); first AI mention: a new constellation thread lights; trial started: stars align into «رصد». Each happens once per milestone | check + text |

All interactions: keyboard-equivalent paths, no information only on hover, honest data (marketing demo labelled "Illustration"), pause control for loops > 5 s.

## 8. App dashboards (unlike generic admin templates)
- **Today = "Tonight's sky":** hero tile (2×2) = your star + engines with real data (P3+) or the setup constellation in P0 (each checklist item is a star that lights when done, which is real progress); NBA tile with Ember action; credits tile as an instrument gauge (display-only values from API); team tile with avatar orbit.
- **Site Overview:** big data-as-hero score, three instrument rings (Technical / Content / GEO readiness), a "what changed" timeline styled as an observation log («سجل الرصد») with timestamps.
- **Tables stay dense and serious** (Semrush-level data density): compact rows, sticky headers, tabular numerals, inline sparklines, row actions on hover/focus. Identity shows in headers, chips and empty states, not in table noise.
- **Navigation:** the sidebar's active item shows a small ring-tick indicator; the workspace switcher shows the workspace as a tiny constellation glyph generated from its ID (deterministic, accessible name).

## 9. Anti-template checklist (PR must confirm none apply)
- [ ] Hero = stock photo/illustration + headline + 3 feature cards + logo strip → **banned**
- [ ] Generic purple-blue gradient blobs, glassmorphism everywhere, gradient text on body copy → banned
- [ ] Stock illustrations of people at laptops, 3D clay characters, generic isometric servers → banned
- [ ] Equal-width 3- or 4-card rows as the main layout on every section → avoid; use bento/asymmetric
- [ ] Default component-library look (unstyled shadcn/Material defaults) → banned; everything uses our tokens and signature details
- [ ] Fake dashboards with invented numbers on marketing → banned (use labelled illustrative demos)
- [ ] Logo walls of companies that aren't customers → banned
- [ ] Generic empty states ("No data") → replace with §6 scenes + one action
- [ ] Motion for its own sake, autoplay loops without pause → banned
- [ ] Arabic as an afterthought (mirrored English layout with clipped text) → banned; design Arabic-first, then LTR
- [ ] Semrush (or any third-party) assets, wording, trademarks or layout copies → banned

## 10. Accessibility & performance guardrails for the identity
Night backgrounds keep text contrast AA (G8); glows never reduce text contrast; the star-field is `aria-hidden` with a text summary nearby; constellation nodes in the app are real buttons/links with names; focus ring visible on dark (`--link` or starlight at ≥ 3:1 vs background); the Living Sky Canvas loads after LCP, has a pause control, and respects the motion tiers (motion-and-animation-spec.md §4); textures are CSS/SVG under a size budget (proposal ≤ 20 KB each, TO DECIDE); custom fonts subset; no CLS from late visuals (reserved boxes).

## 11. Build hooks
- Tokens: `packages/ui/tokens/themes/observatory.json` (direction A) + `signal.json` (Ember action) + Part 1 base; the theme is chosen via `data-theme`.
- Components: `packages/ui/signature/{LivingSky,ConstellationNode,AstrolabeRing,InstrumentGauge,ObservationLog,BentoGrid,EmptyScene,Wordmark}.tsx`.
- Assets: `apps/web/public/art/*.svg|.riv` (licence notes in `art/LICENSES.md`).
- Tasks & acceptance criteria: build-plan-tasks.md "Signature identity tasks (T1.V*)" and the additions to T0.10.x/T0.11.x.

---
## 12. Palette v2: "Clear Sky" light app + "Night Observatory" marketing hero (decision 2026-12-03, Othman t571u, supersedes §3 colors where they conflict)
**Theme decision:** the **app is LIGHT** by default (dark optional later). **Marketing pages open on a DARK Night Observatory hero**, then flow into the light "mist" gradient below the fold, so the transition into the app feels continuous. Othman wanted colors close to the observed reference family (soft aqua-mint gradient, lilac/violet accent, ink black, mint data) but **not identical**. Every Rasad hex differs from the sampled reference values, and all are our own.

| Role | Reference feel (sampled by parent) | **Rasad token (own)** | Contrast (computed) |
|---|---|---|---|
| Hero/mist gradient | ~#DFEDEB → #DDE6EB → #E2E9F0 | `--mist-1` #D9F0EA → `--mist-2` #D8E4EF → `--mist-3` #E6ECF6 | ink on each ≥ 13.8:1 |
| Ink (headlines, filled pill CTA) | ~#191E16 | `--ink` #14181F (cool ink, not green-black) | 17.8:1 on white; white on ink 17.8:1 |
| Lilac/violet accent | ~#BA92F8 | `--violet-300` #B99AF7 (deco), `--violet-400` #A77BF3 (fills), `--violet-600` #6D3FD9 (text/links) | ink on #A77BF3 5.74:1; #6D3FD9 on white 6.24:1 |
| Mint data | ~#70ECC2 | `--mint-400` #5FE3B8 (fills), `--mint-700` #0B7A5C (text) | ink on mint 11.2:1; #0B7A5C 5.31:1 |
| Off-white card | ~#F4F6F6 | `--surface-1` #F3F6F7 | — |
| Blue / sage / light-green bubbles | observed | `--blue-600` #1F5FD1 (5.81:1), `--sky-300` #8EB8F5, `--sage-300` #A9BDB3, `--lime-300` #B7E59A (non-text) | — |

- **Ember is demoted** to `--accent-warm` #B5480F (5.39:1), used only for trial/attention chips and rare highlights. **The primary CTA is now the ink pill** (filled #14181F, white text), with a secondary outline ink pill ("Log in").
- **Night hero tokens:** bg #070A17, text #EEF1FF (17.5:1), muted #A9B2D6 (9.4:1), lilac #B99AF7 (8.5:1), mint #5FE3B8 (12.4:1), blue #8EA2F0 (8.05:1), warm #FF9A5C (9.4:1). On night, the CTA is a light pill (#EEF1FF with ink text). Living Sky glows use mint + lilac at low alpha.
- **Signature shapes (own, not copied):** a lilac announcement bar; one large lilac "constellation card" per page section with a **star-trail line pattern** in a corner (our version of a decorative corner: thin curved orbit lines, not diagonal stripes); white rounded mockup cards (radius token `--radius-xl`) on mist.
- **Typography:** large bold grotesque/neo-grotesque headlines with tight tracking (−1% to −2% Latin, **0 for Arabic**, since Arabic is never letter-spaced). The font pair stays per §4, licences TO VERIFY.
- **Source of truth:** `color-tokens.css` (CSS variables for light + `[data-scene="night"]`). Tailwind v4 `@theme` maps to these variables. CI gate G8 re-computes contrast for every text/background pair listed.
