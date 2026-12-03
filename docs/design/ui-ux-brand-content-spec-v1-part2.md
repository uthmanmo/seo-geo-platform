# UI/UX, Brand and Content Spec (v1) — Part 2: Layout, P0 Shell Screens, Roadmap Inventory
Working name: **Rasad (رصد)** — temporary. Companion to Part 1 (sections 0–8), the Project Blueprint (`docs/00-master.md`) and the P0 Foundations Spec (`docs/p0-spec.md`).
Status: DRAFT v1, written 2026-12-03 (Asia/Riyadh). Everything external is marked **TO VERIFY**. No prices, quotas, statistics or customer logos are invented anywhere in this document.

> Scope guard: this document describes how credits are **displayed** only. How balances are calculated (ledger math) belongs to ADR-005 and is intentionally not defined here. Tenant isolation follows ADR-004 and is not redefined here.

Conventions used below
- Token names (`--brand`, `--surface-1`, `motion.base` …) come from Part 1 §3–4. Component names (Button, Score ring, Stat card …) come from Part 1 §8.
- Message keys follow §14 (`area.screen.element[.state]`). Copy shown here is the seed value for `ar` and `en` catalogs.
- "Primary CTA" = the only element on the screen allowed to use the Aurora gradient (Von Restorff, Part 1 §2).
- Wireframes are drawn LTR for readability; in Arabic (default) everything mirrors via logical properties. Sidebar sits on the **right** in RTL.
- Analytics events use `snake_case`, are product analytics only (no PII in properties; IDs are opaque), and are sent only after consent where consent is required (see global-market-and-i18n.md).

---

## 9. Page templates, layout grid and breakpoints

### 9.1 Breakpoints (proposed; validate with real device analytics after launch)

| Token | Min width | Columns | Gutter | Outer margin | Typical device |
|---|---|---|---|---|---|
| `bp.xs` | 0 | 4 | 16 | 16 | small phones |
| `bp.sm` | 480 | 4 | 16 | 20 | large phones |
| `bp.md` | 768 | 8 | 24 | 24 | tablets portrait |
| `bp.lg` | 1024 | 12 | 24 | 32 | tablets landscape / small laptops |
| `bp.xl` | 1280 | 12 | 24 | 40 | laptops |
| `bp.2xl` | 1536 | 12 | 32 | auto (max content 1440) | desktops |

Rules: containers are fluid up to 1440 px content width; reading-width content (docs, blog, legal) is capped at ~72ch (Part 1 §3.2). Use container queries for cards so a component behaves the same in a sidebar and in the main grid. Mobile-first CSS; logical properties only (`margin-inline-start`, never `margin-left`).

### 9.2 App frame (signed-in)
```
┌──────────────────────────────────────────────────────────────────────────┐
│ TopBar: [≡] [Workspace ▾] [Site ▾]   [⌘K Search…]   [◎ Credits] [🔔] [🌐] [◐] [Avatar] │  56px
├──────────┬───────────────────────────────────────────────────────────────┤
│ Sidebar  │ Breadcrumb (deep pages only)                                  │
│ 264px    │ PageHeader: Title · subtitle · [secondary] [Primary CTA]      │
│ (72px    │───────────────────────────────────────────────────────────────│
│ collapsed│ Content grid (12 col)                                         │
│ icons)   │                                                               │
│          │                                                               │
│ Help ·   │                                                               │
│ Feedback │                                                               │
└──────────┴───────────────────────────────────────────────────────────────┘
StatusBanner (system-wide, above TopBar when present) · Toast region (bottom-end) · Consent banner (bottom)
```
- Sidebar groups (P0 visible items in **bold**, others hidden until their phase ships behind feature flags): **Today**, **Sites**, GEO, Rankings, Keywords, Competitors, Backlinks, Local, Content, Reports, Tasks, Integrations & AI apps, **Credits**, **Settings**, **Help**. Admin appears only for staff roles.
- Mobile (`< bp.lg`): sidebar becomes a Sheet; bottom tab bar: Today, Sites, GEO, Reports, More (P0: GEO and Reports show a "coming soon" sheet, not a dead tab — or are hidden by flag; decision in §10.0).
- Sidebar collapse state persists per user (local preference, not server).

### 9.3 Page templates

| Template | Used by | Structure |
|---|---|---|
| `T-Auth` | sign up, log in, verify, forgot/reset, invite, MFA | Split: brand panel (radar art, promise line; hidden < md) + form card (max 440 px). Language switcher top-end. No sidebar. |
| `T-Onboarding` | create workspace, add first site | Full-height stepper; progress at top; one question per step; back always available. |
| `T-Dashboard` | Today, site Overview | PageHeader + "Next best action" card + grid of Stat cards + feed. |
| `T-List` | Sites, members, sessions, jobs | PageHeader + filter bar + Table (desktop) / card list (mobile) + Pagination. |
| `T-Detail` | site area pages, job detail | Breadcrumb + header with entity identity + Tabs + content. |
| `T-Settings` | settings sections | Left (start) nav of sections + form panels with per-section Save. |
| `T-Report` | reports, audit results | Summary band (Score ring + 3–5 Stat cards) + sections of 5–7 items (Miller). Print/PDF stylesheet. |
| `T-Marketing` | public site | Full-width sections, max content 1200, alternating Surface/Calm backgrounds. |
| `T-Doc` | academy, methodology, legal, changelog | Reading column + table of contents (sticky at `bp.lg+`). |
| `T-System` | 404/500/offline/rate-limit/no-permission/maintenance | Centered illustration + title + one-line explanation + primary action + secondary link + reference ID. |

### 9.4 Layering (z-index tokens)
`z.base 0` · `z.sticky 10` · `z.sidebar 20` · `z.topbar 30` · `z.dropdown 40` · `z.sheet 50` · `z.dialog 60` · `z.toast 70` · `z.tooltip 80` · `z.banner-critical 90`. Never use raw z-index numbers in components.

### 9.5 Global states pattern (applies to every screen)

| State | Pattern | Motion |
|---|---|---|
| Loading | Skeleton that matches the final layout; never a full-page spinner after first paint; show content progressively. | Shimmer (static under reduced motion). |
| Empty | Illustration + one sentence of value + one primary action ("Add your first site"). | Fade-in `motion.base`. |
| Error | Plain-language cause, what the user can do, Retry, and a copyable reference ID (request ID). Keep user input. | No shake on whole page; field-level errors only. |
| Success | Inline confirmation or toast; for meaningful milestones, celebration (Part 1 §4 #9) once. | Toast slide, check morph. |
| Partial / limited | Show what is available, label what is limited and why (plan, credits, permission, rate limit), and the honest way forward. Never a blurred fake-data teaser. | — |

---

## 10. P0 shell screens (build these in T0.10 / T0.11 and related P0 tasks)

### 10.0 Decisions for P0 shell (proposed, instinct to confirm in plan)
1. Features not yet built are **hidden by feature flag**, not shown as dead links. A single "What's coming" item in Help lists the roadmap honestly.
2. Auth uses email + password with mandatory email verification. **Decision 2026-12-03: MFA ships in P0** — TOTP + recovery codes + passkeys (WebAuthn) for everyone; mandatory for Owner/Admin/staff (see §10.15 and decisions-2026-12-03.md).
3. All P0 screens ship in `ar` (default) and `en`, light and dark, RTL and LTR, with axe checks passing.

---

### 10.1 Sign up — `/[locale]/signup`
**Purpose.** Create an account with minimum friction; value is promised, not gated by long forms (Fogg: ability).
```
┌ Brand panel ───────────────┐┌ Form card ───────────────────────────┐
│  (radar sweep, slow)       ││ ‹Logo›                  [العربية ▾]   │
│  "اعرف مكانك في جوجل…"     ││ Create your account                   │
│                            ││ Name            [______________]      │
│                            ││ Work email      [______________]      │
│                            ││ Password        [__________] [👁]     │
│                            ││  ▓▓▓░ strength · rules checklist      │
│                            ││ [ ] I agree to Terms and Privacy      │
│                            ││ [ Create account ]  (Primary CTA)     │
│                            ││ Already have an account? Log in       │
└────────────────────────────┘└───────────────────────────────────────┘
```
**Components.** Input ×3, password visibility toggle (Button icon-only), Progress (strength), Checkbox (NOT pre-ticked; marketing opt-in is a separate unticked checkbox only if required by region), Button primary, Link, Language switcher.
**States.**
- Loading: button shows spinner + "Creating…"; fields disabled; no layout shift.
- Error (server): banner above form; form values kept.
- Success: navigate to Verify email (10.3) with the email shown.
- Limited: if sign-ups are paused (flag) show Banner "Sign-ups are paused for maintenance" + status link.
- Rate-limited: inline message with retry time (from `Retry-After`).
**Microcopy.**

| Key | EN | AR |
|---|---|---|
| auth.signup.title | Create your account | أنشئ حسابك |
| auth.signup.subtitle | Start free. See where you stand in Google and AI answers. | ابدأ مجاناً، واعرف مكانك في جوجل وفي إجابات الذكاء الاصطناعي. |
| auth.signup.name.label | Full name | الاسم الكامل |
| auth.signup.email.label | Work email | البريد الإلكتروني |
| auth.signup.password.label | Password | كلمة المرور |
| auth.signup.password.hint | At least 12 characters. A short sentence works well. | 12 حرفاً على الأقل. جملة قصيرة تفي بالغرض. |
| auth.signup.terms | I agree to the {terms} and {privacy} | أوافق على {terms} و{privacy} |
| auth.signup.submit | Create account | إنشاء الحساب |
| auth.signup.submitting | Creating your account… | جارٍ إنشاء حسابك… |
| auth.signup.haveAccount | Already have an account? {login} | لديك حساب؟ {login} |

**Validation (client + server; server is authority).**

| Rule | EN | AR |
|---|---|---|
| name required | Please enter your name. | يُرجى إدخال اسمك. |
| email format | This email doesn't look right. Check for typos. | يبدو أن البريد غير صحيح. تحقّق من الكتابة. |
| email taken | **Do not reveal.** Always continue to "check your inbox"; if the account exists, email says "someone tried to sign up" (prevents account enumeration). | — |
| password length < 12 (TO VERIFY vs p0-spec policy) | Use at least 12 characters. | استخدم 12 حرفاً على الأقل. |
| password breached (k-anonymity check, provider TO VERIFY) | This password appeared in a known data leak. Please choose another. | ظهرت كلمة المرور هذه في تسريب بيانات معروف. اختر كلمة أخرى. |
| terms unchecked | Please accept the terms to continue. | يُرجى الموافقة على الشروط للمتابعة. |

**Motion.** Form card enters with fade-slide (`motion.slow`, enter easing); strength meter animates width (`motion.fast`); errors fade in, no shake.
**A11y.** Labels visible (no placeholder-only); errors linked via `aria-describedby`; password rules announced politely (`aria-live=polite`); show-password button has `aria-pressed`; autocomplete attributes (`name`, `email`, `new-password`); email field `dir=ltr` + `inputmode=email`.
**Analytics.** `signup_viewed`, `signup_submitted`, `signup_failed{reason_code}`, `signup_succeeded`.

### 10.2 Log in — `/[locale]/login`
**Purpose.** Return fast; recover easily.
```
│ Welcome back                                   │
│ Email     [______________]                     │
│ Password  [__________] [👁]   Forgot password? │
│ [ Log in ]                                      │
│ New here? Create an account                     │
```
**Components.** Input ×2, Button, Link ×2, Alert.
**States.** Loading (button spinner) · Error: generic "Email or password is incorrect" (never say which) · Locked: after N failed attempts (N per p0-spec, TO VERIFY) show lockout message + send lockout alert email (§13.4) · Unverified email: "Verify your email first" + Resend · MFA required: go to 10.2b · Success: go to `returnTo` (validated same-origin) or Today.
**Microcopy.**

| Key | EN | AR |
|---|---|---|
| auth.login.title | Welcome back | أهلاً بعودتك |
| auth.login.submit | Log in | تسجيل الدخول |
| auth.login.forgot | Forgot password? | نسيت كلمة المرور؟ |
| auth.login.error.invalid | Email or password is incorrect. | البريد أو كلمة المرور غير صحيحة. |
| auth.login.error.locked | Too many attempts. For your safety, try again in {minutes} minutes or reset your password. | محاولات كثيرة. حفاظاً على أمانك، حاول بعد {minutes} دقيقة أو أعد تعيين كلمة المرور. |
| auth.login.error.unverified | Please verify your email first. | يُرجى تأكيد بريدك أولاً. |
| auth.login.newHere | New here? {signup} | جديد هنا؟ {signup} |

**Motion.** Same as 10.1. **A11y.** `autocomplete=current-password`; focus moves to error summary on failure. **Analytics.** `login_viewed`, `login_failed{reason_code}`, `login_succeeded`, `login_locked`.

### 10.2b MFA challenge — `/[locale]/login/mfa` (P0 — decided 2026-12-03)
6-digit code input (single field, `inputmode=numeric`, `autocomplete=one-time-code`, Latin digits accepted and Arabic-Indic digits normalized), "Use a recovery code" link, "Trust this device for 30 days" checkbox unticked (duration TO VERIFY with security policy).
Copy: `auth.mfa.title` "Enter your 6-digit code" / "أدخل الرمز المكوّن من 6 أرقام"; `auth.mfa.error` "That code didn't work. Codes refresh every 30 seconds." / "لم يعمل الرمز. تتجدد الرموز كل 30 ثانية."

### 10.3 Verify email — `/[locale]/verify` and `/verify/[token]`
**Purpose.** Confirm email; keep momentum.
```
│        (envelope illustration, gentle float)            │
│ Check your inbox                                         │
│ We sent a link to  ‹user@example.com›                    │
│ [ Open Gmail ] [ Open Outlook ]   (deep links, optional) │
│ Didn't get it? Resend (available in 0:59)                │
│ Wrong email? Change it                                    │
```
**States.** Waiting (above) · Resend cooldown (countdown is real, from server) · Token valid → success screen with celebration-lite (check morph, no confetti) → onboarding · Token expired → "This link has expired" + Resend · Token used → "Already verified" + Continue · Token invalid → generic invalid + Resend.
**Microcopy.**

| Key | EN | AR |
|---|---|---|
| auth.verify.title | Check your inbox | تفقّد بريدك |
| auth.verify.sentTo | We sent a verification link to {email} | أرسلنا رابط التأكيد إلى {email} |
| auth.verify.resend | Resend email | إعادة الإرسال |
| auth.verify.resendIn | Resend available in {seconds}s | يمكنك إعادة الإرسال بعد {seconds} ث |
| auth.verify.expired | This link has expired. We can send you a new one. | انتهت صلاحية الرابط. يمكننا إرسال رابط جديد. |
| auth.verify.success | Email verified. Let's set up your workspace. | تم تأكيد بريدك. لنُجهّز مساحة عملك. |

**A11y.** Countdown announced only at start and end (not every second). Email shown inside `<bdi>`. **Analytics.** `verify_viewed`, `verify_resend_clicked`, `verify_succeeded`, `verify_failed{reason_code}`.

### 10.4 Forgot / reset password — `/forgot`, `/reset/[token]`
**Forgot:** Email field + "Send reset link". Always respond "If an account exists for {email}, we sent a link" (no enumeration).
**Reset:** New password + strength meter + "Sign out of all other sessions" checkbox **ticked by default** (security default, explained in hint). On success: all sessions revoked as per choice, toast "Password updated", go to login (or auto-login per p0-spec, TO VERIFY).

| Key | EN | AR |
|---|---|---|
| auth.forgot.title | Reset your password | إعادة تعيين كلمة المرور |
| auth.forgot.submit | Send reset link | أرسل رابط إعادة التعيين |
| auth.forgot.sent | If an account exists for {email}, a reset link is on its way. | إن كان هناك حساب مرتبط بـ {email} فسيصلك رابط إعادة التعيين. |
| auth.reset.title | Choose a new password | اختر كلمة مرور جديدة |
| auth.reset.signOutOthers | Sign out of all other devices | تسجيل الخروج من الأجهزة الأخرى |
| auth.reset.success | Password updated. Please log in. | تم تحديث كلمة المرور. سجّل الدخول. |
| auth.reset.expired | This reset link has expired. Request a new one. | انتهت صلاحية رابط إعادة التعيين. اطلب رابطاً جديداً. |

**Analytics.** `password_reset_requested`, `password_reset_completed`, `password_reset_failed{reason_code}`.

### 10.5 Accept invite — `/invite/[token]`
**Purpose.** Join a teammate's workspace with clarity about who invited you and what access you get.
```
│ ‹Inviter avatar›  Sara invited you to join                │
│ ┌ Workspace card: ‹logo/initial› Acme Agency · 6 members ┐ │
│ │ Your role: Editor (what this means ⓘ)                  │ │
│ └────────────────────────────────────────────────────────┘ │
│ [ Accept invitation ]    Decline                           │
```
**States.** Signed-out → choose "Create account" (email prefilled + locked) or "Log in". Signed-in with different email → explain mismatch + "Switch account". Expired/revoked → message + "Ask {inviter} for a new invite". Already member → "You're already in" + Open workspace. Success → workspace Today with welcome toast.

| Key | EN | AR |
|---|---|---|
| invite.title | {inviter} invited you to join {workspace} | دعاك {inviter} للانضمام إلى {workspace} |
| invite.role | Your role: {role} | دورك: {role} |
| invite.accept | Accept invitation | قبول الدعوة |
| invite.decline | Decline | رفض |
| invite.mismatch | This invite was sent to {email}. Switch to that account to accept it. | أُرسلت هذه الدعوة إلى {email}. انتقل إلى ذلك الحساب لقبولها. |
| invite.expired | This invitation is no longer valid. Ask {inviter} to send a new one. | لم تعد هذه الدعوة صالحة. اطلب من {inviter} إرسال دعوة جديدة. |

**Roles (display names; permissions per p0-spec/ADR-004):** Owner مالك · Admin مسؤول · Editor محرّر · Viewer مُشاهد. Tooltip explains each in one sentence.
**Analytics.** `invite_viewed`, `invite_accepted`, `invite_declined`, `invite_failed{reason_code}`.

### 10.6 Onboarding — create workspace (+ optional first site) — `/onboarding`
**Purpose.** Reach the first meaningful screen in under 3 minutes (Part 1 §2, Fogg). Endowed progress: step 1 "Account created ✓" is already done.
```
Stepper:  ✓ Account  ●  Workspace  ○  Your site (optional)  ○  Done
┌──────────────────────────────────────────────┐
│ Name your workspace                           │
│ [ Acme Agency            ]                    │
│ Who is it for?  ( ) My business  ( ) Clients  │
│ Main market   [ Saudi Arabia ▾ ]  Language [ العربية ▾ ] │
│ [ Continue ]                       Back        │
└──────────────────────────────────────────────┘
Step 3: Website URL [ https://… ]  [ Add site ]   Skip for now
Done:   score-ring placeholder animates in + "Your workspace is ready" + [Go to Today]
```
**Notes.** "Who is it for" sets defaults only (agency → reports/white-label hints later); never gates features. Market list = ISO countries, searchable Combobox, localized names (CLDR). Site step in P0 only stores the URL and validates format/reachability is **not** checked in P0 (crawling is P1). Workspace slug auto-generated, editable later.

| Key | EN | AR |
|---|---|---|
| onboarding.workspace.title | Name your workspace | سمِّ مساحة عملك |
| onboarding.workspace.hint | Usually your company or agency name. You can change it later. | غالباً اسم شركتك أو وكالتك. يمكنك تغييره لاحقاً. |
| onboarding.audience.label | Who is it for? | لمن هذه المساحة؟ |
| onboarding.audience.own | My own business | لنشاطي التجاري |
| onboarding.audience.clients | My clients (agency or freelancer) | لعملائي (وكالة أو مستقل) |
| onboarding.market.label | Main market | السوق الرئيسي |
| onboarding.site.title | Add your website | أضِف موقعك |
| onboarding.site.skip | Skip for now | تخطَّ الآن |
| onboarding.done.title | Your workspace is ready | مساحة عملك جاهزة |
| onboarding.done.cta | Go to Today | انتقل إلى «اليوم» |

**Validation.** workspace name 2–60 chars (TO VERIFY vs spec): "Use 2 to 60 characters." / "استخدم من 2 إلى 60 حرفاً."; URL: "Enter a full address, like https://example.com" / "أدخل العنوان كاملاً، مثل https://example.com"; IDN domains accepted and shown in Unicode, stored as punycode.
**Motion.** Stepper progress line fills (`motion.base`); step content slides in the reading direction (mirrors in RTL); Done uses celebration #9 once per workspace.
**Analytics.** `onboarding_started`, `onboarding_step_completed{step}`, `onboarding_site_skipped`, `onboarding_completed{duration_bucket}`.

### 10.7 Today dashboard — `/w/[ws]/today`
**Purpose.** Answer "what should I do now?" P0 has no SEO data yet, so the dashboard is honest: setup checklist + roadmap, no fake charts.
```
PageHeader: Good morning, Othman            [ Add site ] (Primary)
┌ Next best action ───────────────────────────────────────────┐
│ ◎ Add your first site so we can start watching it.  [Add]   │
└─────────────────────────────────────────────────────────────┘
┌ Setup checklist (3/6) ──────┐ ┌ Credits ──────────┐ ┌ Team ─────────┐
│ ✓ Create account            │ │ Balance  ‹n›      │ │ 1 member       │
│ ✓ Verify email              │ │ View activity →   │ │ Invite →       │
│ ✓ Create workspace          │ └───────────────────┘ └────────────────┘
│ ○ Add a site                │
│ ○ Invite a teammate         │ ┌ What's coming (honest roadmap) ─────┐
│ ○ Choose language & theme   │ │ Site audit · GEO readiness · …       │
└─────────────────────────────┘ └──────────────────────────────────────┘
```
**Components.** Card (Next best action, accent border), Checklist (Progress + list), Stat card (credits; no sparkline in P0), Card (team), Card (roadmap), Button.
**States.** Loading: skeleton cards · Empty: is the default P0 state above · Error: per-card error with retry (one failing card doesn't break the page) · Success: checklist item check morph; when all done → card collapses into "You're all set" with one-time glow · Limited: if user is Viewer, hide "Add site"/"Invite" and show "Ask an admin to add sites".

| Key | EN | AR |
|---|---|---|
| today.greeting.morning | Good morning, {name} | صباح الخير يا {name} |
| today.greeting.evening | Good evening, {name} | مساء الخير يا {name} |
| today.nba.addSite | Add your first site so we can start watching it. | أضِف موقعك الأول لنبدأ متابعته. |
| today.checklist.title | Get set up | جهّز حسابك |
| today.checklist.progress | {done} of {total} done | أُنجز {done} من {total} |
| today.allSet | You're all set. We'll show your first insights here. | كل شيء جاهز. ستظهر هنا أولى النتائج. |
| today.roadmap.title | What's coming | ما القادم |

Greeting uses the user's time zone. **A11y.** Checklist is a list with `aria-checked` semantics via native checkboxes (read-only) or status text. **Analytics.** `today_viewed`, `nba_clicked{action}`, `checklist_item_completed{item}`.

### 10.8 Sites list (placeholder) — `/w/[ws]/sites`
**Purpose.** Manage sites; in P0 only add/rename/remove (soft) — no data.
```
PageHeader: Sites                          [ Add site ]
Filter: [Search sites…]
Table: Site (favicon + domain, bdi) | Market | Added | Status chip "Waiting for P1 audit" | ⋯
Mobile: cards
```
**Add site Dialog:** URL, display name (optional), market. **Remove:** confirm Dialog typed-confirmation not needed in P0 (no data); use soft-delete + Undo toast for 10 s (duration TO VERIFY vs data rules; "zero-delete" policy → archive, not hard delete).
**States.** Empty: illustration (radar with no blips) "No sites yet" + Add site · Limited: site limit reached per plan (limit value from config, never hard-coded) → Banner "Your plan includes {n} sites" + "See plans" (no dark pattern).

| Key | EN | AR |
|---|---|---|
| sites.title | Sites | المواقع |
| sites.add | Add site | إضافة موقع |
| sites.empty.title | No sites yet | لا توجد مواقع بعد |
| sites.empty.body | Add a website and we'll start watching how it shows up in Google and AI answers. | أضِف موقعاً وسنبدأ بمتابعة ظهوره في جوجل وفي إجابات الذكاء الاصطناعي. |
| sites.status.pending | Ready for first audit (coming soon) | جاهز لأول فحص (قريباً) |
| sites.archive.confirm | Archive {site}? You can restore it from Settings. | أرشفة {site}؟ يمكنك استعادته من الإعدادات. |
| sites.archive.undo | Site archived. Undo | تمت أرشفة الموقع. تراجع |
| sites.limit | Your plan includes {count, plural, one {# site} other {# sites}}. | تتضمن خطتك {count, plural, zero {لا مواقع} one {موقعاً واحداً} two {موقعين} few {# مواقع} many {# موقعاً} other {# موقع}}. |

**Analytics.** `site_added`, `site_archived`, `site_restored`, `site_limit_hit`.

### 10.9 Settings
`T-Settings` with sections: Profile · Security & sessions · Language & region · Appearance · Notifications (P0: email prefs only) · Workspace · Members · Archived items. Each section saves independently; unsaved-changes guard on navigation.

**10.9.1 Profile** — avatar (upload ≤ size from config; crop Dialog), name, email (change requires re-verification + password), time zone (auto-detected suggestion, Combobox).

| Key | EN | AR |
|---|---|---|
| settings.profile.title | Profile | الملف الشخصي |
| settings.profile.save | Save changes | حفظ التغييرات |
| settings.profile.saved | Saved | تم الحفظ |
| settings.profile.emailChange | We'll send a link to {email} to confirm the change. | سنرسل رابطاً إلى {email} لتأكيد التغيير. |

**10.9.2 Security & sessions** — change password; MFA setup (QR + manual key in monospace, `dir=ltr`; recovery codes shown once with Copy/Download); sessions table: device/browser, approx. location (coarse, from IP — privacy note), last active, "This device" chip, Revoke; "Sign out of all other sessions" (danger secondary, confirm Dialog).

| Key | EN | AR |
|---|---|---|
| settings.sessions.title | Active sessions | الجلسات النشطة |
| settings.sessions.current | This device | هذا الجهاز |
| settings.sessions.revoke | Sign out | تسجيل الخروج |
| settings.sessions.revokeAll | Sign out of all other sessions | الخروج من كل الجلسات الأخرى |
| settings.sessions.revokeAll.confirm | You'll stay signed in here. Everyone else using your account will be signed out. | ستبقى متصلاً هنا، وسيُسجَّل الخروج من كل الأجهزة الأخرى. |
| settings.mfa.enable | Turn on two-step verification | تفعيل التحقق بخطوتين |
| settings.mfa.recovery | Save these recovery codes somewhere safe. Each works once. | احفظ رموز الاسترداد في مكان آمن. كل رمز يعمل مرة واحدة. |

**10.9.3 Language & region** — Interface language (Arabic, English; others greyed "coming later" hidden by flag), Numerals (Latin 0-9 / Arabic-Indic ٠-٩; default Latin in tables — Part 1 §5), Date format preview, Week start (Saturday/Sunday/Monday), Time zone. Live preview card shows a sample Stat card in the chosen settings. Changing language re-renders without full reload and flips direction with a 240 ms cross-fade (no slide, avoids disorientation).

| Key | EN | AR |
|---|---|---|
| settings.language.title | Language and region | اللغة والمنطقة |
| settings.language.interface | Interface language | لغة الواجهة |
| settings.language.numerals | Numbers | الأرقام |
| settings.language.numerals.latin | Western (0123) | غربية (0123) |
| settings.language.numerals.arabic | Arabic-Indic (٠١٢٣) | هندية-عربية (٠١٢٣) |
| settings.language.weekStart | Week starts on | يبدأ الأسبوع يوم |

**10.9.4 Appearance** — Theme: System / Light / Dark (segmented control with mini previews); Reduce motion: Follow system / Always reduce; Density: Comfortable / Compact (tables).

**10.9.5 Members** (`T-List`) — table: member (avatar, name, email in bdi), role (Select, disabled for self and last Owner), status (Active / Invited · expires in…), ⋯ (resend, revoke invite, remove). "Invite members" Dialog: tag input for multiple emails, role Select, optional message. Guardrails: cannot remove last Owner; role change confirmation for Owner transfer.

| Key | EN | AR |
|---|---|---|
| members.title | Members | الأعضاء |
| members.invite | Invite members | دعوة أعضاء |
| members.invite.emails | Email addresses | عناوين البريد |
| members.invite.sent | {count, plural, one {Invite sent} other {# invites sent}} | {count, plural, one {أُرسلت دعوة} two {أُرسلت دعوتان} few {أُرسلت # دعوات} many {أُرسلت # دعوة} other {أُرسلت # دعوة}} |
| members.lastOwner | A workspace needs at least one owner. | يجب أن يكون لمساحة العمل مالك واحد على الأقل. |
| members.remove.confirm | Remove {name} from {workspace}? They'll lose access right away. | إزالة {name} من {workspace}؟ سيفقد الوصول فوراً. |

**Analytics (settings).** `settings_saved{section}`, `session_revoked`, `sessions_revoked_all`, `mfa_enabled`, `member_invited{count_bucket}`, `member_role_changed`, `member_removed`.

### 10.10 Credits display — `/w/[ws]/credits` + TopBar Credits meter
**Purpose.** Transparency: what you have, what you used, what things cost — before any paid action. **Display only; all numbers come from the API. Ledger math is defined in ADR-005 and not here.**
```
TopBar meter:  ◎ 1,240   (hover/focus → popover: balance · used this month · "View activity")
Page:
┌ Balance (Stat card, large tabular numerals) ┐ ┌ What credits buy (table from config) ┐
│ ‹balance›  credits                          │ │ Action · Cost (from price catalog)    │
└─────────────────────────────────────────────┘ └───────────────────────────────────────┘
Activity table: Date/time (user TZ) | Description | Change (+/−, colored AND signed) | Reference
Filters: date range · type
```
**States.** Loading skeleton · Empty activity: "No activity yet" · Error: "We couldn't load your credits. Your balance is safe." + Retry · Limited/low: when balance below a threshold from config → Banner (warning, not danger) "Running low" + honest options; zero → cost-preview chips on actions show "Not enough credits" and the action button is disabled with explanation (never fails after click).
**Cost preview chip (global component).** "Uses {n} credits" / "يستهلك {n} رصيداً" (ICU plural); shown on every paid action button from P1 on; value comes from server price catalog.

| Key | EN | AR |
|---|---|---|
| credits.title | Credits | الرصيد |
| credits.balance | Balance | الرصيد المتاح |
| credits.unit | {count, plural, one {# credit} other {# credits}} | {count, plural, zero {لا رصيد} one {رصيد واحد} two {رصيدان} few {# أرصدة} many {# رصيداً} other {# رصيد}} |
| credits.whatTheyBuy | What credits buy | ماذا يشتري الرصيد |
| credits.activity | Activity | السجل |
| credits.low | You're running low on credits. | رصيدك يقترب من النفاد. |
| credits.error | We couldn't load your credits right now. Your balance is safe. | تعذّر تحميل الرصيد الآن. رصيدك محفوظ. |
| credits.costPreview | Uses {count, plural, one {# credit} other {# credits}} | يستهلك {count, plural, one {رصيداً واحداً} two {رصيدين} few {# أرصدة} many {# رصيداً} other {# رصيد}} |

**A11y.** +/- changes include text ("added"/"used"), not color only; numbers in `<bdi>` with `font-variant-numeric: tabular-nums`. **Analytics.** `credits_viewed`, `credits_meter_opened`, `credits_low_shown`.
*(Arabic plural forms above must be reviewed by a native speaker; ICU categories zero/one/two/few/many/other per CLDR — TO VERIFY with CLDR data.)*

### 10.11 Admin — Jobs — `/admin/jobs` (staff only)
**Purpose.** See background jobs (queues per p0-spec) and act safely.
```
Filters: queue ▾ · status (queued/running/succeeded/failed/dead) ▾ · workspace · time range
Table: Job ID (mono, copy) | Type | Workspace | Status chip | Attempts | Created | Duration | ⋯
Row → Drawer: payload (redacted, JSON viewer), attempts timeline, last error (stack collapsed), logs link, trace ID
Actions: Retry (failed/dead), Cancel (queued/running), — each with confirm + reason field; every action written to admin audit log.
```
**States.** Empty "No jobs match these filters" · Error · Auto-refresh toggle (polling interval from config; pauses when tab hidden). **Security.** Requires staff role + recent re-auth for mutations (TO VERIFY with p0-spec); payload secrets redacted server-side, never client-side.
Copy keys: `admin.jobs.title` "Jobs" / "المهام الخلفية"; `admin.jobs.retry` "Retry" / "إعادة المحاولة"; `admin.jobs.reason` "Reason (saved to audit log)" / "السبب (يُحفظ في سجل التدقيق)".
**Analytics.** none beyond audit log (internal tool).

### 10.12 System pages (`T-System`)

| Page | Trigger | Title EN / AR | Body EN / AR | Primary action |
|---|---|---|---|---|
| 404 | unknown route | Page not found / الصفحة غير موجودة | This page may have moved, or the link is wrong. / ربما نُقلت الصفحة أو أن الرابط غير صحيح. | Go to Today / الذهاب إلى «اليوم» (or Home if signed out) |
| 500 | unhandled server error | Something went wrong on our side / حدث خطأ من جهتنا | It's not you. We've been notified. Reference: {id} / المشكلة ليست منك، وقد أُبلغنا بها. المرجع: {id} | Try again / حاول مجدداً |
| Offline | `navigator.onLine=false` / fetch fails | You're offline / أنت غير متصل | We'll reconnect automatically. Changes you made are saved on this device. (only if true for the screen) / سنعيد الاتصال تلقائياً. | Retry / إعادة المحاولة |
| Rate-limited (429) | API returns 429 | Slow down a little / تمهّل قليلاً | Too many requests in a short time. Try again in {seconds}s. / طلبات كثيرة في وقت قصير. حاول بعد {seconds} ث. | Try again (enabled when timer ends) |
| No permission (403) | role lacks permission | You don't have access / ليست لديك صلاحية | Ask a workspace admin to give you access. / اطلب من مسؤول مساحة العمل منحك الصلاحية. | Request access (P1) / Go back |
| Maintenance | flag | We'll be right back / سنعود قريباً | Scheduled maintenance. Check the status page for updates. / صيانة مجدولة. تابع صفحة الحالة. | Status page |
| Plan limit | feature beyond plan | This needs a different plan / تتطلب هذه الميزة خطة أخرى | Explain the limit plainly + compare link; no countdowns. | See plans |

Illustrations: abstract radar variations (404: sweep finds nothing; offline: broken signal; 429: radar cooling). Each page shows the request/trace ID with Copy. Motion: illustration fade + subtle sweep (static under reduced motion). Analytics: `system_page_viewed{type}`.

### 10.13 Global elements in P0
- **Command palette (⌘/Ctrl K):** P0 commands: go to Today/Sites/Settings/Credits, add site, invite member, switch workspace, switch language, switch theme, log out. Fuzzy search matches Arabic with and without diacritics and hamza variants (normalize: أ/إ/آ→ا, ة/ه, ى/ي — for **search matching only**, never for display).
- **Workspace switcher:** list + "Create workspace". **Notification center:** P0 = system notices only. **Help beacon:** links to docs + "What's coming". **Status banner:** from status config. **Toasts:** max 3 stacked, auto-dismiss 5 s except errors (persistent), pause on hover/focus.

---

## 11. Roadmap screen inventory (P1+). Do NOT build in P0.
Phase numbers follow the Blueprint (P1 audit + GEO readiness, P2 Search Console, P3 GEO visibility BYOK, P4 content + reports, P5 keyword/competitor data, P6 backlinks, P7 agency). Where the Blueprint differs, the Blueprint wins (TO VERIFY against `docs/00-master.md`). Data sources: see feature-parity-matrix.md. Every screen gets the 5 states from §9.5; "limited" for data screens means "needs BYOK key / provider not connected / credits / plan".

| # | Screen | Phase | Purpose | Key components | Signature UX |
|---|---|---|---|---|---|
| 11.1 | Site Overview | P1 | One-page health of a site across Google + AI | Score ring ×3 (Technical, Content, GEO readiness), Stat cards, Next best action, recent changes feed | Score count-up; "what changed since last run" diff chips |
| 11.2 | Site Audit — summary | P1 | Crawl results by severity | Score ring, Issue row list grouped (Errors/Warnings/Notices), crawl stats, crawl-progress with radar sweep | Live crawl progress (real counts, not fake bar) |
| 11.3 | Site Audit — issue detail | P1 | Why it matters + how to fix + affected URLs | Markdown how-to, Table of URLs (virtualized), "Mark fixed / ignore", export CSV, create Task | AR+EN how-to written natively |
| 11.4 | Site Audit — page detail | P1 | Everything about one URL | Tabs: Issues, Meta, Headings, Links, Schema, Performance (CWV field data if available via CrUX/GSC, TO VERIFY), AI crawler access | Side-by-side "how Google sees / how AI bots see" |
| 11.5 | Crawl settings | P1 | Scope, user agent, limits, schedule, robots respect, auth-protected staging (basic auth) | Form sections, cost preview chip | Estimated pages + credit cost before start |
| 11.6 | GEO readiness | P1 | Can AI systems read, trust and cite this site? | Checklist cards: AI crawler access (robots.txt per bot), llms.txt presence/validity (spec status TO VERIFY), structured data/entity checks, author/E-E-A-T signals, content chunkability, Arabic content quality signals, sitemap | Each check: pass/warn/fail + why + fix snippet (Code block) |
| 11.7 | Schema builder | P1 (also free tool) | Generate JSON-LD (Organization, LocalBusiness, Product, FAQ, Article, Breadcrumb…) | Form → live Code block, validate, copy | Arabic fields supported; validation against schema.org types |
| 11.8 | Sitemap & robots inspector | P1 | Parse/validate sitemaps and robots rules | Tree list, Table, tester input "Is URL allowed for {bot}?" | Instant tester |
| 11.9 | Search Console — connect | P2 | OAuth connect, choose properties | Stepper, permission explainer | Explains scopes in plain words before redirect |
| 11.10 | Search Console — performance | P2 | Clicks, impressions, CTR, position by query/page/country/device | Line/area charts with accessible table, filters, compare ranges, Arabic query clustering | Spelling-variant grouping for Arabic queries |
| 11.11 | Search Console — indexing | P2 | Index coverage + URL inspection (API availability TO VERIFY) | Table, status chips | — |
| 11.12 | Rankings (position tracking) | P2/P5 | Track keywords daily by country/city/device | Table with sparklines + delta chips, distribution chart, SERP features icons, tags | Rank delta chips slide; data source BYOK SERP provider TO VERIFY |
| 11.13 | Local / Maps grid | P5 | Rank on Google Maps across a geo grid | Map grid heatmap (accessible table fallback), grid size/radius config with cost preview, competitor overlay | Grid cells reveal with stagger |
| 11.14 | Local listings & reviews | P6+ (TO DECIDE) | GBP info, reviews monitoring/reply drafts | Cards, review list, reply composer (AI draft, human sends) | Never auto-publishes |
| 11.15 | GEO visibility — prompt sets | P3 | Define prompts (AR dialects + EN), markets, engines | Prompt table, tag input, dialect selector (Gulf, Egyptian, Levantine, Maghrebi, MSA), import CSV | Suggested prompts from keywords/GSC |
| 11.16 | GEO visibility — dashboard | P3 | Share of AI voice, mention rate, citation rate, sentiment, by engine & over time | Stat cards, stacked bars per engine, competitor comparison, variance band | Honest variance: "ran N times, mentioned in k" |
| 11.17 | GEO visibility — answer viewer | P3 | Read actual answers | AI answer viewer (highlighted mentions, cited sources list), run history, diff between runs | Typing preview animation (#8) on first open only |
| 11.18 | GEO citations | P3 | Which URLs AI engines cite; gaps vs competitors | Table, domain grouping, "pages to create/improve" | Links to Content brief |
| 11.19 | Keywords — research | P5 | Volume, difficulty, CPC, intent, SERP features, Arabic spelling variants | Search bar, filter chips, Table, keyword detail drawer, add to list | Variant cluster ("سيارات/سيارة/السيارات") |
| 11.20 | Keywords — lists/manager & clusters | P5 | Save, cluster, assign to pages | Tree list, cluster map | Drag to cluster |
| 11.21 | Keyword gap | P5 | Shared/missing/weak keywords vs competitors | Venn-like bars + Table | — |
| 11.22 | Competitors — domain overview | P5 | Any domain's organic/paid/AI snapshot | Stat cards, charts, top pages, top keywords | Compare up to N domains (N from config) |
| 11.23 | Competitors — compare & top pages | P5 | Side-by-side | Table, charts | — |
| 11.24 | Traffic & market (estimates) | P7+ (provider TO VERIFY; may not ship) | Estimated traffic/market share | Charts with "estimate" labels | Always labelled as estimate + source |
| 11.25 | Backlinks — overview | P6 | Referring domains, anchors, new/lost | Stat cards, charts, tables | Provider BYOK TO VERIFY |
| 11.26 | Backlink audit / gap / outreach | P6 | Toxic-signal review (heuristics labelled), gap vs competitors, outreach CRM-lite | Tables, status pipeline (Kanban) | Outreach emails drafted, user sends from own mailbox |
| 11.27 | Content — briefs | P4 | SERP + AI-answer informed briefs AR/EN | Brief editor, outline, entities, questions, target prompts | Brief cites its sources |
| 11.28 | Content — writing assistant / optimizer | P4 | Score a draft for SEO+GEO, readability (Arabic), originality notes | Editor, side panel checks, score ring | Arabic spell/variant checker |
| 11.29 | Content — plan/calendar | P4 | Content plan across months | Calendar, Kanban | — |
| 11.30 | Content — audit (existing pages) | P4 | Which pages to update/merge/remove | Table with decay signals (GSC) | — |
| 11.31 | Social helper | P4+ | Repurpose content into posts, drafts only | Composer, platform previews | Never auto-posts in v1 |
| 11.32 | Ads research (PPC) | P7+ (TO DECIDE; provider TO VERIFY) | Paid keywords/ads copy; Google Ads helper agent | Tables, ad preview | Read-only research first |
| 11.33 | Reports — builder | P4 | Drag widgets into a branded report | Grid builder, widget library, theme (white-label P7) | Live preview; PDF export with RTL |
| 11.34 | Reports — schedules & share | P4 | Email/PDF schedules, share links (expiring) | Schedule form, link settings | — |
| 11.35 | Tasks | P4 | Turn issues into tasks; assign, due dates | List/Kanban, Task drawer, links to source | — |
| 11.36 | AI agents (SEO Agent / Compass-like assistant) | P4+ | Chat over your own data, propose actions, never act without confirm | Chat panel, tool-call cards, cost preview | Shows which data it used |
| 11.37 | Integrations & AI apps (MCP) | P3/P4 | Connect GSC, GA4 (TO VERIFY), WordPress plugin, Chrome extension, BYOK LLM keys, MCP clients | Integration cards, key manager (scopes, spend caps), connection health | See mcp-and-ai-integrations.md |
| 11.38 | Billing & plans | P1+ (when payments ship) | Plan, invoices, payment method, top-ups, tax info | Plan cards (prices from config, none invented), invoice table, tax ID fields | Cancel in 2 clicks, no confirmshaming |
| 11.39 | Notifications center & preferences | P1 | In-app + email + PWA push per event type | Settings matrix | Quiet hours |
| 11.40 | Agency — clients & white-label | P7 | Client workspaces, branding, custom domain for reports, client portal | Client list, brand settings, portal preview | — |
| 11.41 | API keys & usage | P3+ | Personal/workspace API keys for API + MCP | Key table, scopes, last used, spend cap | Key shown once |
| 11.42 | Admin — users, workspaces, credit adjustments (via approved ADR-005 flow only), feature flags, audit log | P0–P1 | Back office | Tables, drawers, reason-required actions | Every action audited |
| 11.43 | Support/help center | P1 | Searchable docs, contact, ticket status | Search, article template, contact form | AR+EN articles |
| 11.44 | Google algorithm updates tracker | P5 (free tool) | Timeline of confirmed updates (source: Google Search Status Dashboard, TO VERIFY) + volatility from own tracked set | Timeline, chart | Labels "confirmed" vs "observed" |
| 11.45 | Search Radar (AR SERP index) | P5 (free tool) | Public index of Arabic Google results volatility/trends from own data only | Charts, explainer | Methodology link |

Mobile priorities: 11.1, 11.12, 11.16, 11.17, 11.35 and reports viewing must be excellent on phones (PWA). Builders (11.33) are desktop-first with read-only mobile.

---

## 10.14 Gap-fill screens (added during coverage review)

### 10.14.1 Settings → Workspace (Owner/Admin)
Fields: name, slug (with availability check), logo/initial, main market, default report language, time zone (workspace), audience. Danger zone: archive workspace (typed confirmation of workspace name; zero-delete → archive; restoration by support within a window TO DECIDE), transfer ownership.
Copy: `settings.workspace.title` "Workspace" / "مساحة العمل"; `settings.workspace.archive` "Archive workspace" / "أرشفة مساحة العمل"; `settings.workspace.archive.confirm` "Type {name} to confirm" / "اكتب {name} للتأكيد".

### 10.14.2 Settings → Privacy & data
Download my data (async job → email link; JSON/CSV), delete my account (re-auth + explanation of what happens to workspaces you own; grace period TO DECIDE with lawyer; email confirmation), cookie preferences (opens consent manager), connected apps (P3: AI apps/MCP, revoke).
Copy: `settings.privacy.export` "Download my data" / "تنزيل بياناتي"; `settings.privacy.export.started` "We're preparing your file. We'll email you when it's ready." / "نجهّز ملفك، وسنرسل لك رسالة عند جاهزيته."; `settings.privacy.delete` "Delete my account" / "حذف حسابي"; `settings.privacy.delete.body` "This removes your personal data after {days} days. Workspaces you own must be transferred or archived first." / "سيتم حذف بياناتك الشخصية بعد {days} يوماً. يجب نقل ملكية مساحات العمل التي تملكها أو أرشفتها أولاً."
Analytics: `data_export_requested`, `account_deletion_requested`.

### 10.14.3 Settings → Notifications (P0 email-only)
Matrix: event × channel (Email now; In-app, Push later). P0 events: security alerts (always on, cannot disable — explained), product updates (opt-in, unticked by default where consent required), weekly digest (P1).
Copy: `settings.notifications.securityLocked` "Security emails are always on to protect your account." / "رسائل الأمان مفعّلة دائماً لحماية حسابك."

### 10.14.4 Cookie consent banner (public + app, region-aware)
Shown where required (rules TO VERIFY per region): "We use essential cookies to run Rasad. With your OK, we'll also use analytics cookies to improve it." / "نستخدم ملفات تعريف الارتباط الأساسية لتشغيل رصد، ومع موافقتك نستخدم ملفات التحليلات لتحسينه." Buttons equal weight: "Accept analytics" / "قبول التحليلات", "Essential only" / "الأساسية فقط", "Settings" / "الإعدادات". No pre-ticked boxes; choice stored with timestamp + version.

### 10.14.5 Admin (P0 minimum beyond jobs; per p0-spec TO VERIFY)
Users (search, view, lock/unlock with reason, resend verification), Workspaces (view, members, archive state), Feature flags (toggle with reason), Audit log viewer (filter by actor/action/target/time; read-only; export). Credit adjustments screen appears only after ADR-005 approval and follows its rules.
All admin mutations: staff role + MFA + reason → audit log.

### 10.14.6 Help & What's coming
Help beacon panel: search docs, top articles, contact support (form → email), keyboard shortcuts, "What's coming" (roadmap phases from Part 2 §11 with honest "planned" labels), status link, changelog link.


---

## 10.15 MFA in P0 (decision 2026-12-03) — screens & rules
Policy: TOTP (RFC 6238) + 10 single-use recovery codes (count TO DECIDE) + passkeys (WebAuthn). **Mandatory** for workspace Owner/Admin and all staff; optional (recommended) for Editor/Viewer. Passkey may be used as the second factor or as a passwordless sign-in (both are AAL2-capable — TO VERIFY NIST 800-63B wording).

| Screen / element | Where | Behavior | Keys |
|---|---|---|---|
| Onboarding step "Protect your account" | between Account and Workspace steps for creators (Owners) | choose passkey (recommended) or authenticator app; "Remind me later" allowed once; skipping shows pending banner | onboarding.security.* |
| Sensitive-action gate | Dialog on invites, role changes, API keys, billing, archive, transfer | blocks action until MFA enrolled; one CTA to enrol, returns to the action afterwards | security.gate.* |
| Pending banner | top of app for Owner/Admin without MFA | persistent, dismissible per session only | security.banner.mfaPending |
| Settings → Security | TOTP setup (QR + manual key `dir=ltr`, confirm code), recovery codes (view once, download, regenerate with confirm), passkeys list (name, created, last used, remove), disable MFA (blocked for mandatory roles) | settings.mfa.*, settings.passkeys.* |
| Login | after password → `/login/mfa` (TOTP or passkey or recovery code); "Sign in with a passkey" button on login page | auth.mfa.*, auth.passkey.* |
| Re-auth | before sensitive settings (step-up): password or passkey within a recent window (TO DECIDE) | auth.reauth.* |
| Emails | MFA enabled/disabled, passkey added, recovery codes regenerated | email.mfaChanged.*, email.passkeyAdded.* |

States: passkey unsupported browser → fall back to TOTP; user cancels WebAuthn prompt → neutral retry message; lost device → recovery code → forced re-enrolment; all codes used → support flow with identity checks (policy TO DECIDE).
Motion: QR card fades in; successful enrolment = check morph + gentle glow (no confetti). A11y: QR always accompanied by manual key text; WebAuthn prompts announced; code input accepts Arabic-Indic digits.
Analytics: `mfa_enrol_started{method}`, `mfa_enrolled{method}`, `mfa_skipped_once`, `mfa_gate_shown{action}`, `mfa_challenge_failed{method}`, `passkey_added`, `recovery_code_used`.
