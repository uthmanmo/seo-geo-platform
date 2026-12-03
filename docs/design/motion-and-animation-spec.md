# Motion & Animation Spec (programming-ready) — Rasad
Draft 2026-12-03 (Othman t569u: "very high-level animation"). Extends Part 1 §4 (tokens + 9 signature animations), which remain valid. The quality bar is Linear/Stripe/Vercel/Apple-level polish: motion that **explains** (where things came from, what changed, what's happening), never decorates for its own sake. Browser-support and licence facts are **TO VERIFY**. Duration/spring values are **our proposed tokens**, tuned by design review and not taken from any external source.

## 1. Principles
1. **Purposeful:** every animation answers "what changed?", "where did it go?" or "is it working?".
2. **Fast by default:** UI feedback ≤ 160 ms; transitions ≤ 400 ms; expressive moments ≤ 1200 ms and rare.
3. **Physical but calm:** springs for direct manipulation, eased curves for system transitions; no bounce on data.
4. **Directional & bidi-aware:** motion follows reading direction (mirrors in RTL).
5. **Interruptible:** any animation can be interrupted by user input without jank (Motion/WAAPI handle retargeting).
6. **Accessible:** `prefers-reduced-motion` → non-essential motion removed and essential motion replaced by fades/instant state (WCAG 2.2 SC 2.3.3 Animation from Interactions (AAA, adopted as our rule) and SC 2.2.2 Pause, Stop, Hide (A) — TO VERIFY wording).
7. **Performance-first:** transform/opacity/filter (sparingly) only; 60 fps target on mid-range phones; never cause CLS.

## 2. Tokens (extend `packages/ui/tokens/motion.json`)
```json
{
  "duration": { "instant": 100, "fast": 160, "base": 240, "slow": 400, "expressive": 800, "hero": 1200 },
  "easing": {
    "standard":   "cubic-bezier(0.2, 0, 0, 1)",
    "enter":      "cubic-bezier(0, 0, 0, 1)",
    "exit":       "cubic-bezier(0.3, 0, 1, 1)",
    "emphasized": "cubic-bezier(0.2, 0, 0, 1.0)",
    "linear":     "linear",
    "dataDraw":   "cubic-bezier(0.33, 0, 0.2, 1)"
  },
  "spring": {
    "snappy":  { "stiffness": 500, "damping": 40, "mass": 1 },
    "gentle":  { "stiffness": 260, "damping": 30, "mass": 1 },
    "soft":    { "stiffness": 160, "damping": 24, "mass": 1 },
    "toggle":  { "stiffness": 700, "damping": 35, "mass": 0.8 }
  },
  "stagger": { "step": 40, "max": 8 },
  "distance": { "xs": 4, "sm": 8, "md": 16, "lg": 32 },
  "scale": { "press": 0.98, "pop": 1.02 }
}
```
Rules: components import tokens only (lint rule rejects raw ms/curves). `distance` values in px are applied with **logical direction** (`x = dir === 'rtl' ? -d : d`) via a helper `inlineOffset(d)`. Values are proposals: tune in the gallery with design review, and the change is recorded in the RFC log.

## 3. Stack (PROPOSED; versions/licences TO VERIFY)

| Need | Choice | Why | Fallback |
|---|---|---|---|
| Component & layout motion, gestures, springs, shared layout | **Motion** (formerly Framer Motion) for React, using the lightweight `m`/`LazyMotion` features | declarative, interruptible, layout animations, reduced-motion hook; bundle can be lazy-loaded (TO VERIFY size) | CSS transitions + WAAPI |
| Simple transitions/hover/press | **CSS** (transitions, `@starting-style`, keyframes) | zero JS | — |
| Page/route transitions | **View Transitions API** (same-document, Next.js integration TO VERIFY; cross-document `@view-transition` TO VERIFY support) | native, GPU-composited, shared-element morphs | instant swap + fade |
| Scroll-driven storytelling (marketing) | **CSS scroll-driven animations** (`animation-timeline: view()/scroll()`, support TO VERIFY) with IntersectionObserver fallback; GSAP ScrollTrigger only if needed (GSAP licence now free incl. plugins — TO VERIFY) | native perf off main thread where supported | static layout |
| Illustrative vector animations (empty states, onboarding, celebrations) | **Rive** (runtime + state machines; licence/runtime size TO VERIFY) | interactive, small files, state machines respond to data | static SVG |
| Simple vector loops (if designers use After Effects) | Lottie via `lottie-web`/dotLottie light player (licence TO VERIFY) | ecosystem | static SVG |
| 3D/WebGL hero (optional) | **Not by default.** Optional Three.js/OGL "radar field" shader on desktop high-end only, lazy-loaded after LCP | wow factor, but heavy | Canvas 2D radar (default) |
| Charts draw-in | chart lib (Visx per ADR-D06) + SVG `stroke-dashoffset` / clip-path reveals | precise control, RTL | instant render |
| Number count-up | tiny in-house `useCountUp` with `Intl.NumberFormat` per frame (rAF), tabular numerals | locale numerals during animation | final value |

Decision: **Canvas 2D for the hero radar** (small, controllable, works on low-end devices). WebGL is only an optional enhancement behind `capabilities.highEnd` and a flag.

## 4. Capability tiers (low-end device / battery / data fallback)
```ts
type MotionTier = 'full' | 'lite' | 'reduced';
// reduced: prefers-reduced-motion: reduce OR user setting "Always reduce"
// lite: (navigator.hardwareConcurrency <= 4) OR (deviceMemory <= 4, where supported) OR saveData OR battery low (Battery API where supported — TO VERIFY availability) OR measured long frames > threshold in first 5 s
// full: otherwise
```

| Feature | full | lite | reduced |
|---|---|---|---|
| Hero radar | Canvas sweep 60 fps + blips + parallax | sweep at lower fps, no parallax | static radar image, blips fade in once |
| WebGL field | optional | off | off |
| Scroll storytelling | scroll-linked | reveal-once on enter | content visible, no motion |
| Page transitions | shared-element morph | crossfade 160 ms | instant |
| Count-ups | 700 ms | 400 ms | final value |
| Chart draw-in | 600–800 ms | 300 ms | instant |
| Skeleton shimmer | animated gradient | animated (slower) | static block |
| Celebrations | Rive burst + glow | glow only | check icon + text |
| AI-thinking | animated orbit/dots + streaming text | dots | static "Working…" text + progress text |

All tiers keep the same information. Motion is never the only carrier of meaning (status text always present).

## 5. Choreography patterns
- **Enter:** fade + inline/vertical offset `distance.sm`, `duration.base`, `easing.enter`. Lists stagger `40 ms`, max 8 items, and the rest appear together.
- **Exit:** fade + scale 0.98, `duration.fast`, `easing.exit`.
- **Hierarchy:** container first, then content (≤ 80 ms offset), then the primary CTA last (draws the eye).
- **Shared element:** card → detail page morph (view-transition-name = `site-${id}`); title text crossfades.
- **Direction:** forward navigation slides content from the inline-end, back from the inline-start (mirrored in RTL). Steppers move in the reading direction.
- **Numbers:** count up from the previous value (not from 0) when data refreshes; deltas pulse once (`scale.pop`) with a color + arrow + text.

## 6. Signature animations (detailed)

| # | Name | Spec | Reduced |
|---|---|---|---|
| S1 | Hero radar sweep | Canvas 2D; sweep 360° per 4 s (`linear`), blips light up when the sweep passes (opacity 0→1 over 240 ms, decay 1.6 s); labels (Google, Maps, AI answers…) fade in with stagger; pauses on `visibilitychange` and when out of viewport (IntersectionObserver); DPR-aware; ≤ 1 ms/frame budget target | static radar + labels |
| S2 | GEO visibility pulse | concentric ring pulse from the brand dot when mention rate is computed; ring count = engines; 1 pulse per update | none |
| S3 | Score ring | stroke-dashoffset 0→value over 700 ms `dataDraw`; number counts up in sync; +glow once if improved (Aurora, 400 ms) | final state |
| S4 | Chart draw-in | lines: path length reveal 600 ms; bars: grow from baseline with 30 ms stagger; area: clip-path reveal; time axis direction per ADR (RTL decision); tooltips follow pointer with `spring.snappy` | instant |
| S5 | Rank delta chip | slides from the inline-start 8 px + fade 160 ms; up = success color + ↑ + text, down = danger + ↓ + text | fade only |
| S6 | Skeleton shimmer | gradient sweep 1.4 s loop; shimmer direction follows reading direction; content swaps with 160 ms crossfade, layout fixed (no CLS) | static |
| S7 | Page transition | View Transitions: root crossfade 200 ms + shared elements morph 320 ms `standard` | instant |
| S8 | AI-thinking state | three-dot orbit (Aurora) + live step text ("Asking Gemini… 2 of 5 runs"), streamed answer text with highlighted brand mentions (typing preview, first view only); progress is **real** (run count), never fake | text only |
| S9 | Celebration | Rive burst (≤ 1.2 s) + glow; once per milestone (first audit, trial start, first improvement); dismissable; never for trivial actions | check + text |
| S10 | Command palette | open: scale 0.98→1 + fade 160 ms; results list height animates with `spring.gentle`; selection highlight slides (layoutId) | instant |
| S11 | Toasts | enter from the bottom inline-end, 240 ms; stack reflow with layout animation; pause on hover/focus | fade |
| S12 | Crawl progress | real counters (pages crawled / found) + radar mini-sweep; never an indeterminate fake % | counters only |

## 7. Micro-interactions per component (gallery must demonstrate each)

| Component | Interaction |
|---|---|
| Button | hover: bg tone shift 100 ms; press: scale 0.98 `instant`; loading: label crossfades to spinner + "…ing" text, width locked (no CLS) |
| IconButton | hover circle fade; press scale |
| Input/Textarea | focus ring fade-in 100 ms; error: border color + icon fade (no shake); character counter color shift near limit |
| PasswordInput | strength bar width `spring.gentle`; rule checklist items check-morph |
| Checkbox/Radio | check path draw 160 ms; radio dot scale `spring.snappy` |
| Toggle | knob `spring.toggle`, track color 160 ms; knob direction mirrors in RTL |
| Select/Combobox/Menu/Popover | open: fade + 4 px offset from the trigger side, 160 ms; close 100 ms |
| Tooltip | delay 400 ms in, 0 out; fade 100 ms |
| Dialog | backdrop fade 200 ms; panel scale 0.98→1 + fade 240 ms; exit 160 ms; focus moves after the enter animation starts (no wait) |
| Drawer/Sheet | slide from the inline-end (desktop) / bottom (mobile) `spring.gentle`; drag-to-dismiss on mobile |
| Tabs | indicator slides (shared layout) `spring.snappy`; panel crossfade 160 ms |
| Stepper | progress line fill 240 ms; step check morph |
| Card/StatCard | hover lift: translateY(-2px) + shadow 160 ms (pointer devices only); value count-up on first view |
| Table | row hover bg 100 ms; sort icon rotate 160 ms; new rows highlight fade 1.2 s; virtualization with no animation on scroll |
| Badge/Chip | appear scale 0.9→1 160 ms; removable chip exit scale + fade |
| Progress | value transitions 240 ms `standard` |
| Toast | §6 S11 |
| Copy button | icon morph copy→check 160 ms, reverts after 1.5 s |
| Tag input | new tag pop `scale.pop` |
| Language switch | 240 ms crossfade of the whole app (direction flip without slide) |
| Theme switch | View Transition circular reveal from the toggle (full tier only; TO VERIFY support), else crossfade |

## 8. Per-screen notes
### P0 screens

| Screen | Motion |
|---|---|
| Auth (sign up/log in/verify/reset/MFA/invite) | brand panel: slow radar (lite tier on mobile); form card enter `slow`; errors fade; verify success check morph; MFA QR fade-in; passkey prompt shows device-pulse icon while waiting |
| Onboarding | stepper progress; step content slides in reading direction; endowed progress check on "Account" animates on load; Done = S9 celebration (once) + score-ring placeholder S3 |
| Today | cards stagger in (max 8); checklist check morph; NBA card subtle Aurora border shimmer once on first load |
| Sites | rows stagger first load only; archive = row collapse 240 ms + Undo toast; restore = row expand + highlight |
| Settings | section switch crossfade; saved state "Saved ✓" morph in the Save button; sessions revoke row collapse |
| Credits | balance count-up from previous value; activity rows fade; low-balance banner slides down 240 ms (no CLS — space reserved) |
| Admin jobs | status chip color transitions; running jobs: subtle progress stripe (reduced: none); auto-refresh highlights changed rows |
| System pages | illustration variants (S1 static frames + minimal loop); 429 countdown ring |
| Command palette | S10 |

### Marketing pages

| Page | Motion |
|---|---|
| Home | Hero: S1 radar + headline word-by-word fade (≤ 600 ms total; Arabic animated by **words**, never letters, to keep ligatures); scroll story: "Problem → How it works → Pillars" with view-timeline reveals; feature pillars cards tilt-free hover lift; product screenshots with scroll-linked subtle parallax (full tier); GEO explainer: animated answer viewer (S8) with highlighted mention |
| Features | section reveals; per-feature mini demos as Rive/SVG loops (pause offscreen) |
| Pricing | toggle monthly/annual: numbers crossfade (values from config); comparison table sticky header; no animated "discount" gimmicks |
| Free tools | result reveal: checks list stagger + score ring S3 |
| Blog/Academy/Docs | minimal: reading progress bar, TOC highlight slide |

### Free-trial page `/free-trial`
Hero radar (S1) with goal self-selection chips that **retarget the radar** (selecting "AI answers" brightens AI blips via a Rive/Canvas state); CTA hover glow (Ember); "How it works" three steps draw a connecting line in the reading direction on scroll; final CTA band subtle Aurora gradient drift (8 s loop, full tier only, paused offscreen); trial-start celebration S9 after verification.

## 9. Performance budgets for motion
- 60 fps target (16.7 ms frames) on a mid-range Android reference device (model TO DECIDE); no long tasks > 50 ms caused by animation.
- Animate only `transform`, `opacity` (and `filter`/`clip-path` sparingly, profiled). Never animate `width/height/top/left/margin`. `will-change` only during the animation.
- **CLS:** reserve space for banners/skeletons; animated elements never push layout; CLS budget as per Part 4 §15.3.
- **INP:** interaction handlers do not wait for animations; feedback within 100 ms; heavy animations start after `requestIdleCallback`/LCP.
- **LCP:** hero text and CTA are the LCP candidates and render without JS; the radar canvas loads after first paint (dynamic import), so it never blocks LCP.
- Lazy-load Rive/Lottie/WebGL assets with IntersectionObserver; asset size budgets per animation (proposal: ≤ 60 KB per Rive file, TO DECIDE); the Motion library is code-split from the marketing critical path.
- Pause all loops offscreen and on hidden tabs; stop after N loops where possible (WCAG 2.2.2: anything > 5 s needs pause/stop — TO VERIFY; we provide a pause control on the hero).

## 10. Testing
- **Unit:** `useMotionTier` matrix (reduced/lite/full), `inlineOffset` RTL, `useCountUp` formatting per locale/numerals.
- **Visual regression:** Playwright screenshots with animations **disabled** (`prefers-reduced-motion` emulation + `animation: none` test stylesheet) for deterministic snapshots, plus end-state snapshots for S3/S4/S9 in 4 variants (ar/en × light/dark).
- **Motion E2E:** Playwright with `page.clock` (TO VERIFY API) to step time and assert the final states; verify the radar pauses on `visibilitychange`.
- **Reduced-motion E2E:** emulate `reduce` → assert no element has a running animation longer than 0 ms except allowed fades (via `document.getAnimations()`).
- **Performance in CI:** Lighthouse CI on home + free-trial (CLS/TBT budgets); a trace-based check for long tasks during the hero animation (Chrome tracing via Playwright, TO VERIFY); bundle budget for motion chunks (size-limit).
- **Manual:** low-end device pass each phase; screen reader check that animated status changes are announced via text, not motion.

## 11. Per-task animation acceptance criteria
Added to build-plan-tasks.md (§"Animation acceptance criteria per task").


> Identity tie-in: signature visuals, the Living Sky hero, constellation interactions and empty scenes are specified in `signature-visual-identity-spec.md`; their motion uses the tokens and tiers above.
