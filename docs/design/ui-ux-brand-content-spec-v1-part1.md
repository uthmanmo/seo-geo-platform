# UI/UX, Brand and Content Spec (v1) — Part 1 (saved from Othman's paste, source: Claude Code)
Saved 2026-12-03. Working name: Rasad (رصد), temporary. Companion to Project Blueprint and P0 Foundations Spec.

## 0. How to use
- P0 builds only the shell screens (Section 10, Part 2). Section 11 is a roadmap inventory.
- T0.10 (design system, i18n, RTL) and T0.11 (app shell) follow Sections 3-8 exactly.
- TO VERIFY: font licenses, contrast ratios (automated check), third-party client names.
- All user-visible text from message catalogs (AR/EN). Every screen defines 5 states: loading, empty, error, success, partial/limited.

## 1. Brand and personality
- Positioning: the radar for being found in Google, Maps and AI answers.
- Promise EN: See where you stand in Google and in AI answers, and know exactly what to do next.
- Promise AR: اعرف مكانك في جوجل وفي إجابات الذكاء الاصطناعي، وافهم بالضبط ما الخطوة التالية.
- Personality: clear, confident, warm, quick; expert not intimidating; celebrates progress, never shames bad numbers.
- Tone: plain words first (jargon in tooltip); action-led ("Fix 3 issues to gain visibility"); honest about uncertainty ("AI answers vary; we ran this 5 times"); respectful of effort; Arabic = simple neutral MSA, written natively, native-speaker review before launch.

## 2. Behavioral-science principles (application / guardrail)
Hick's law (one primary action; "Next best action") / advanced options reachable. Miller chunking (cards of 5-7, progressive disclosure) / never hide costs. Fogg model (URL -> first insight < 3 min) / no fake urgency. Endowed progress / must be real. Peak-end (celebrate audit finish) / no trivial confetti. Goal gradient (score rings, checklists) / no streak guilt. Loss aversion gently (what changed + fix) / no scare tactics. Social proof / no invented numbers or logos. Von Restorff (only primary CTA + critical alerts use gradient). Gestalt. Jakob's law (sidebar, top bar, command palette). Doherty <400ms (optimistic UI, skeletons) / never fake progress bars. Fitts (44px targets, thumb zone). Trust cues (credit cost before paid action, undo, security page) / no hidden auto-renewals. Variable reward (weekly digest) / no gambling mechanics.
Hard bans: pre-ticked upsells, confirmshaming, hidden cancel, fake countdowns, fake scarcity, forced account creation before value.

## 3. Visual system
### 3.1 Color tokens (dark / light) — must pass WCAG 2.2 AA by automated check
--bg #0A0E1F / #F7F8FD; --surface-1 #121830 / #FFFFFF; --surface-2 #1A2142 / #EEF0FA; --border #2A3363 / #E1E5F3; --text #EEF1FF / #12162B; --text-muted #A5ADD6 / #555C82;
--brand violet #7C5CFF / #5B3FE0; --brand-2 aqua #22D3C5 / #0E9F94; --accent coral #FF7A6B / #E5503F;
--success #34D399 / #0F9F6E; --warning #FFB547 / #B7791F; --danger #FF5D73 / #D6304B; --info #5AA8FF / #2F6FD1.
Gradients (sparingly): Aurora linear-gradient(135deg,#7C5CFF 0%,#22D3C5 55%,#FF7A6B 100%); Calm linear-gradient(160deg,#1A2142 0%,#0A0E1F 100%). No body text on gradients.
Dataviz 8 colors (never color alone; distinct markers + direct labels): violet #7C5CFF, aqua #22D3C5, coral #FF7A6B, amber #FFB547, sky #5AA8FF, lime #A3E635, pink #F472B6, slate #94A3B8. Colorblind check TO VERIFY.
Semantics: green/aqua improved; coral/red declined/critical; amber attention; violet brand/neutral action.
### 3.2 Typography (free, TO VERIFY license + Arabic coverage)
UI/body IBM Plex Sans Arabic; display Readex Pro; code JetBrains Mono; tabular figures for metrics. Self-host, subset, font-display swap. Scale rem: 0.75, 0.875, 1, 1.125, 1.25, 1.5, 1.875, 2.25, 3. Line-height Arabic body 1.75, headings 1.3. Line length 65-75. Arabic never letter-spaced or italic.
### 3.3 Spacing/shape/depth
4px grid; spacing 4,8,12,16,24,32,48,64. Radius 8 inputs, 12 cards, 20 dialogs/hero, full pills. Light: soft layered shadows; dark: border + glow (0 0 0 1px border, 0 8px 32px rgba(124,92,255,.12)). Glass blur only for floating elements w/ solid fallback.
### 3.4 Icons/illustration
One line icon set (Lucide or similar, TO VERIFY), 1.5px stroke; directional icons flip in RTL, logos don't. Abstract radar/signal/constellation art with aurora gradient; no stock photos. Empty states: light illustration + one action.

## 4. Motion system
Tokens: instant 100ms (hover/press), fast 160ms, base 240ms, slow 400ms, expressive 700-1200ms (rare). Easing: standard cubic-bezier(0.2,0,0,1); enter (0,0,0,1); exit (0.3,0,1,1).
Signature animations: 1 radar sweep (home hero + long audits, pauses when tab hidden); 2 score ring 0->value count-up 700ms + one-time glow if improved; 3 rank delta chips slide/fade; 4 skeleton shimmer (static if reduced motion); 5 stagger reveal 40ms steps max 8; 6 page transitions shared-element morph / fade-slide; 7 micro-interactions (press scale .98, toggle spring, copy check morph, toast slide); 8 GEO answer typing preview with highlighted brand mentions; 9 celebration moment (aurora burst, once per milestone, dismissable).
Rules: respect prefers-reduced-motion; animate transform/opacity; 60fps on mid-range phone; none >1.2s except loaders; CSS first then small lib (Motion/Framer Motion, TO VERIFY version + bundle size); mirror slide directions in RTL.

## 5. RTL / languages / global
Arabic default, English second; built for many languages (ICU plurals, locale numbers/dates/currency/time zones). Roadmap after validation: FR, TR, ES, ID, UR, FA, PT, DE (native review + font coverage). Logical CSS only; direction icons mirror; chart time-axis direction decided by ADR after user testing. Numerals user setting (Latin default in tables). Layouts tolerate +40% text; no fixed-width text buttons. Mixed-direction strings via bdi/dir=auto. ICU collation per ADR. Show local currency where payment supports it; always show what a credit buys.

## 6. Accessibility (WCAG 2.2 AA)
Keyboard-complete, 2px brand focus ring offset 2, skip links, landmarks, semantic HTML, labels/errors tied programmatically, 44px targets, color not sole signal, charts with text summaries + data tables, reduced motion, NVDA + VoiceOver (AR/EN), 200% zoom, axe in CI + manual audit each phase.

## 7. Information architecture
Public: Home; Features hub + page per feature; Pricing; Free tools (AI readiness check, Arabic spelling checker, schema builder, Search Radar); Blog; Academy; Case studies; About; Security/trust; Methodology (how GEO is measured); Changelog; Contact; Legal; Status link.
Auth: sign up, log in, verify email, forgot/reset, accept invite, MFA.
App: Home (Today); Sites; per-site area; Content; Reports; Tasks; Integrations and AI apps (MCP); Credits and billing; Settings; Help.
Per-site (phased): Overview, Audit, Rankings, Search Console, GEO visibility, Keywords, Competitors, Backlinks, Local and Maps, Content, Ads, Reports.
Admin: users, workspaces, credit adjustments, jobs, feature flags, audit log. System: 404, 500, offline, maintenance, rate-limited, plan-limit, no-permission.
Nav: desktop collapsible sidebar (right in RTL), top bar (site switcher, command palette Ctrl/Cmd K, credits meter, notifications, language, theme, profile); mobile bottom tabs (Home, Sites, GEO, Reports, More); breadcrumbs on deep pages.
Global: workspace + site switchers; credits meter; cost-preview chip before paid actions; notification center; help beacon; feedback; status banner; consent banner.

## 8. Component library (packages/ui; all states, both directions + themes)
Button (primary/secondary/ghost/danger/loading/icon-only); Input, Textarea, Select, Combobox, Multi-select, Tag input, Date range, Toggle, Checkbox, Radio, Slider; Dialog, Drawer, Sheet, Popover, Tooltip, Toast, Banner, Alert; Tabs, Stepper, Breadcrumb, Pagination; Card, Stat card, Score ring, Progress, Badge, Chip; Table (sortable, filterable, sticky header, column chooser, virtualized, CSV export), Tree list; Charts (line, bar, area, stacked, donut, heatmap, map grid for local rankings, sparklines, funnel) w/ accessible summaries; Empty/Skeleton/Error states; Avatar, Menu, Command palette; Code block; Markdown renderer; File drop; Language/theme switchers; Workspace/site switchers; Issue row; AI answer viewer (answer, highlighted mentions, cited sources).
Each documents anatomy, variants, states, RTL, keyboard, motion, do/don't; internal component gallery page.

## NOTE
Part 2 (screens, Section 10 P0 shell screens, Section 11 roadmap inventory, content/copy, MCP integrations) not yet received. Othman said: save only, do not reply.
