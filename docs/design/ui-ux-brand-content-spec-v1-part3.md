# UI/UX, Brand and Content Spec (v1) — Part 3: Marketing Site, Emails, Message Catalog
Working name Rasad (رصد), temporary. Continues Part 1 (§0–8) and Part 2 (§9–11). Draft 2026-12-03.
Rules: no invented prices, statistics, testimonials, customer counts or logos. Where proof is needed, use a placeholder block that renders **nothing** until real data exists (`<Proof source="…">` with empty fallback). Headlines are written natively in each language.

## 12. Public marketing site

### 12.0 Global rules
- URL structure: `/{locale}/…` with `ar` default (e.g. `/ar/`, `/en/`). Root `/` redirects by `Accept-Language` **once** with a visible switcher; never force-redirect returning users who chose a language (cookie). hreflang + x-default (see global-market-and-i18n.md §5).
- Rendering: static/ISR for marketing pages; Core Web Vitals budgets in Part 4 §15.3.
- Header: Logo · Features ▾ (mega-menu grouped: Audit & GEO readiness · AI visibility · Rankings & Local · Keywords & Competitors · Content & Reports · Agencies) · Free tools ▾ · Pricing · Resources ▾ (Blog, Academy, Methodology, Changelog, Case studies) · [Log in] · [Start free] (Primary CTA) · language switcher.
- Footer: product links, free tools, resources, company (About, Security, Contact, Careers placeholder), legal (Terms, Privacy, Cookies, Refunds, DPA, Acceptable use, Subprocessors), status link, language, social links (only real accounts).
- Every page: one primary CTA, OG image template (auto-generated, bilingual), JSON-LD (Organization + WebSite on home; SoftwareApplication on product pages — rating fields omitted until real reviews exist; Article on blog; FAQPage only where real FAQ content is visible; BreadcrumbList).

### 12.1 Home `/`

| Section | Content outline | EN headline / subhead | AR headline / subhead |
|---|---|---|---|
| Hero | Radar animation (Part 1 §4 #1): sweep reveals blips labelled Google, Maps, ChatGPT, Gemini, Perplexity, AI Overviews (names TO VERIFY for trademark use; text labels, no logos without permission). URL input "Check your site" → free AI readiness check (no sign-up needed for first result). | **Be found everywhere people search.** / See where you stand in Google, Maps and AI answers — and exactly what to fix next. | **كن حاضراً أينما يبحث الناس.** / اعرف مكانك في جوجل والخرائط وإجابات الذكاء الاصطناعي، وما الذي تُصلحه أولاً. |
| Problem | Search changed: answers come from AI, not only links. 3 short cards. | Search isn't just ten blue links anymore. | البحث لم يعد مجرد عشر نتائج زرقاء. |
| How it works | 3 steps: Connect site → We watch Google + AI → Fix the next best thing. Animated stepper. | Three steps to being found. | ثلاث خطوات لتكون في الواجهة. |
| Feature pillars | 6 cards → feature pages (Audit & GEO readiness; AI visibility; Rankings & Maps; Keywords & competitors; Content; Reports & agencies). | Everything for SEO and GEO, in one place. | كل ما تحتاجه للسيو والظهور في الذكاء الاصطناعي، في مكان واحد. |
| Arabic-first | Spelling variants, dialect prompts, RTL reports. | Built for Arabic from day one — and ready for the world. | مبني للعربية من اليوم الأول، وجاهز للعالم. |
| GEO explainer | What GEO is, why variance matters, our honest method (link Methodology). | Measured honestly. AI answers change, so we run them more than once. | قياس صادق: إجابات الذكاء الاصطناعي تتغيّر، لذلك نعيد التشغيل أكثر من مرة. |
| AI apps / MCP | Use Rasad inside your AI assistant (list of supported clients only once verified). | Your SEO data, inside the AI tools you already use. | بيانات السيو داخل أدوات الذكاء الاصطناعي التي تستخدمها. |
| Proof | Empty until real: case studies, quotes, numbers. | — | — |
| Pricing teaser | "Start free, pay with credits as you grow" (no numbers unless from pricing config). | Start free. Pay only for what you use. | ابدأ مجاناً، وادفع مقابل ما تستخدمه فقط. |
| FAQ | 6–8 real questions (data sources, BYOK, privacy, languages, cancel anytime). | Questions, answered. | أسئلة وأجوبة. |
| Final CTA | URL input again. | See where you stand — free. | اعرف مكانك مجاناً. |

### 12.2 Features hub `/features` and feature pages `/features/{slug}`
Hub: grid of all features with phase badge ("Available" / "Coming soon") — never market a feature as live before it ships.
Feature page template: Hero (headline, subhead, product screenshot from real build or abstract illustration) → Problem → What you get (3–5 capabilities) → How it works → Data sources & honesty note → Related features → FAQ → CTA.

| Slug | EN headline | AR headline |
|---|---|---|
| site-audit | Find what's holding your site back. | اكتشف ما يعيق موقعك. |
| geo-readiness | Make your site easy for AI to read and cite. | اجعل موقعك سهل القراءة والاستشهاد للذكاء الاصطناعي. |
| ai-visibility | Know when AI mentions you — and when it doesn't. | اعرف متى يذكرك الذكاء الاصطناعي، ومتى يتجاهلك. |
| rank-tracking | Track rankings by country, city and device. | تابع ترتيبك حسب الدولة والمدينة والجهاز. |
| local-maps | See how you rank across the map, street by street. | اعرف ترتيبك على الخريطة، حياً بحي. |
| keyword-research | Find the words your customers really use — in every spelling. | اعثر على الكلمات التي يستخدمها عملاؤك فعلاً، بكل طرق كتابتها. |
| competitors | See what works for your competitors. | اعرف ما الذي ينجح لدى منافسيك. |
| backlinks | Understand who links to you and why it matters. | افهم من يربط بموقعك ولماذا يهم ذلك. |
| content | Plan, write and improve content that ranks and gets cited. | خطّط واكتب وحسّن محتوى يتصدّر ويُستشهد به. |
| reports | Client-ready reports in Arabic and English. | تقارير جاهزة للعملاء بالعربية والإنجليزية. |
| agencies | Run every client from one place, under your brand. | أدِر جميع عملائك من مكان واحد، وباسم علامتك. |
| ai-apps | Use your data in Claude, ChatGPT, Gemini, Cursor and more. (client list TO VERIFY at launch) | استخدم بياناتك داخل Claude وChatGPT وGemini وCursor وغيرها. |
| integrations | Connect Search Console, WordPress and your tools. | اربط Search Console وووردبريس وأدواتك. |

### 12.3 Pricing `/pricing` (structure only — all values from pricing config; none in this doc)
Sections: Plan cards (Free · Starter · Pro · Agency — names TO DECIDE) with monthly/annual toggle (annual discount shown only if configured) · Credits explainer ("What a credit buys" table from price catalog, same source as app §10.10) · Top-ups · BYOK explainer (your own API keys = no markup on LLM/SERP costs; TO DECIDE) · Full comparison table (sticky header, collapsible groups, mobile accordion) · Currency selector (local currencies where payment provider supports, TO VERIFY) · Taxes note (VAT etc., TO VERIFY per region) · Refund policy link · FAQ · Enterprise/contact.
Copy: Headline EN "Simple plans. Credits for the heavy lifting." / AR "خطط بسيطة، ورصيد للمهام الثقيلة." Subhead EN "Start free. Upgrade or cancel anytime." / AR "ابدأ مجاناً، وقم بالترقية أو الإلغاء متى شئت."
Guardrails: no fake "most popular" badge unless based on real data; no countdowns; show what renews and when.

### 12.4 Free tools (lead magnets; rate-limited; no sign-up for first result; optional email for full report)

| Tool | Path | What it does | Data | Headline EN / AR |
|---|---|---|---|---|
| AI readiness check | `/tools/ai-readiness` | Robots rules for AI crawlers, llms.txt, schema, basic crawlability for one URL | own fetcher | Is your site ready for AI search? / هل موقعك جاهز لبحث الذكاء الاصطناعي؟ |
| Arabic spelling variants checker | `/tools/arabic-spelling` | Show common spelling variants (hamza, ta marbuta, ya/alif maqsura, with/without "ال") for a keyword | own rules (volume needs provider, P5) | Every way people write your keyword. / كل الطرق التي يكتب بها الناس كلمتك. |
| Schema builder | `/tools/schema-builder` | JSON-LD generator + validator | own | Structured data, without the code headache. / بيانات منظّمة بلا تعقيد. |
| Robots.txt & AI bots tester | `/tools/robots-tester` | Test which bots can crawl a URL | own | Who's allowed to read your site? / من المسموح له بقراءة موقعك؟ |
| llms.txt generator | `/tools/llms-txt` | Draft an llms.txt (proposal status TO VERIFY) | own | Give AI a map of your site. / امنح الذكاء الاصطناعي خريطة لموقعك. |
| Search Radar | `/radar` | Volatility of tracked Arabic SERPs from our own tracked set (P5) | own tracking | The pulse of Arabic search. / نبض البحث العربي. |
| Google updates | `/google-updates` | Timeline of officially confirmed updates (source TO VERIFY) | public source | Every Google update, explained simply. / كل تحديثات جوجل، بشرح بسيط. |
| Meta/SERP preview | `/tools/serp-preview` | Preview title/description in AR/EN, pixel width | own | See your page the way Google shows it. / شاهد صفحتك كما تظهر في جوجل. |

Each tool page: tool → result → explanation → "Track this over time" CTA → related academy lesson. Abuse controls: per-IP rate limit, CAPTCHA only after threshold (provider TO VERIFY), no fetching private IPs (SSRF guard).

### 12.5 Blog `/blog`
Index (featured + latest + categories: GEO, Technical SEO, Local, Arabic SEO, Product news), article template (title, author with real bio, date + updated date, reading time, TOC, body, key takeaways box, related posts, CTA), author pages, category pages, RSS. Articles in AR and EN are separate originals, linked via hreflang only when they are true equivalents.

### 12.6 Academy `/academy`
Courses → lessons (T-Doc), progress saved for signed-in users, quizzes optional (P4+), certificates later (TO DECIDE). Starter tracks: "GEO basics", "Technical SEO for Arabic sites", "Local SEO in the Gulf", "Reporting for agencies".
Headline EN "Learn SEO and GEO, step by step." / AR "تعلّم السيو والظهور في الذكاء الاصطناعي خطوة بخطوة."

### 12.7 Case studies `/case-studies`
Template ready, **empty state until real, approved customer stories exist**: Challenge → What they did → Results (only verified numbers with permission) → Quote (with written consent). Placeholder page says "Our first stories are coming soon." / "قصص نجاح عملائنا الأولى قادمة قريباً."

### 12.8 Security & trust `/security`
Sections: Data we collect and why · Encryption in transit/at rest (state only what's implemented) · Tenant isolation (link ADR-004 summary when approved) · Access controls & MFA · BYOK key handling (encrypted, never logged) · Subprocessors list · Data residency (current region; future options) · Responsible disclosure (security.txt, contact) · Status page link. No certifications claimed unless obtained.
EN "Your data, treated with care." / AR "بياناتك في أيدٍ أمينة." — avoid over-claiming: subhead EN "Here's exactly how we protect it." / AR "إليك بالضبط كيف نحميها."

### 12.9 Methodology `/methodology`
How every metric is computed: audit checks list, GEO readiness checks, AI visibility (prompt sets, engines, number of runs, variance, share of AI voice formula, citation definitions, sentiment method + limits), rankings sources, estimates labelling. Versioned (changelog of methodology).
EN "How we measure. No black boxes." / AR "كيف نقيس؟ بلا صناديق سوداء."

### 12.10 Changelog `/changelog`
Entries: date, version tag, category (New/Improved/Fixed), bilingual, screenshot optional, RSS. Also in-app "What's new" dot.

### 12.11 About, Contact, Careers
About: mission, story (real), team (real only). Contact: form (name, email, topic, message; consent checkbox where required), support email, response-time statement only if committed. Careers: placeholder until hiring.

### 12.12 Legal (drafts must be written/reviewed by a lawyer — TO VERIFY per region)
Terms of Service · Privacy Policy (GDPR, KSA PDPL, UAE PDPL and others per global-market-and-i18n.md — TO VERIFY) · Cookie Policy + consent manager · Refund Policy · Data Processing Addendum (DPA) · Subprocessors · Acceptable Use Policy (incl. no scraping abuse, no spam outreach) · AI disclosure (how AI features work, BYOK data flows) · Imprint/company details where required. Each legal page: version, effective date, change summary, AR+EN; state which language prevails (lawyer decision).

### 12.13 Status page
External status page (hosted service TO DECIDE) at `status.{domain}`: components (App, API, MCP, Crawler, GEO runs, Email), incidents, maintenance, subscribe. Linked from footer, system pages, Help.

---

## 13. Email templates (transactional)
Rules: plain, short, one CTA button + fallback plain link; both HTML and text parts; `dir="rtl" lang="ar"` on `<html>` and on root table for Arabic; fonts fall back to system Arabic fonts (web fonts unreliable in email clients); no images required to understand; inline CSS; dark-mode safe colors; preheader text; footer with company address (where legally required), reason you got this email, and for non-transactional emails an unsubscribe link (one-click List-Unsubscribe header for digests). Language = recipient's preference; for invites to unknown users, the inviter's workspace language. Links expire (durations per p0-spec, TO VERIFY). In P0, emails are written to `./tmp/mail/*.html` by FileEmailProvider (environment addendum §3).

### 13.1 Verify email

| Part | EN | AR |
|---|---|---|
| Subject | Confirm your email for Rasad | أكّد بريدك الإلكتروني في رصد |
| Preheader | One click and you're in. | نقرة واحدة وتبدأ. |
| Body | Hi {name}, please confirm this is your email so we can keep your account secure. | مرحباً {name}، يُرجى تأكيد بريدك حتى نحافظ على أمان حسابك. |
| Button | Confirm email | تأكيد البريد |
| Footnote | This link expires in {hours} hours. If you didn't sign up, you can ignore this email. | تنتهي صلاحية الرابط خلال {hours} ساعة. إن لم تكن أنت من سجّل، تجاهل هذه الرسالة. |

### 13.2 Password reset

| Part | EN | AR |
|---|---|---|
| Subject | Reset your Rasad password | إعادة تعيين كلمة مرور رصد |
| Body | We got a request to reset your password. If it was you, use the button below. | وصلنا طلب لإعادة تعيين كلمة المرور. إن كنت أنت، استخدم الزر أدناه. |
| Button | Choose a new password | اختيار كلمة مرور جديدة |
| Footnote | The link expires in {minutes} minutes. Didn't ask for this? Your password hasn't changed; you can ignore this email. | تنتهي صلاحية الرابط خلال {minutes} دقيقة. لم تطلب ذلك؟ كلمة مرورك لم تتغير، ويمكنك تجاهل الرسالة. |

### 13.2b Sign-up attempt on existing account (anti-enumeration companion)
Subject EN "Someone tried to create an account with your email" / AR "حاول شخص إنشاء حساب ببريدك". Body: "You already have an account. Log in or reset your password." / "لديك حساب بالفعل. سجّل الدخول أو أعد تعيين كلمة المرور."

### 13.3 Workspace invite

| Part | EN | AR |
|---|---|---|
| Subject | {inviter} invited you to {workspace} on Rasad | دعاك {inviter} إلى {workspace} على رصد |
| Body | {inviter} ({inviterEmail}) wants you to join {workspace} as {role}. {message?} | يدعوك {inviter} ({inviterEmail}) للانضمام إلى {workspace} بدور {role}. {message?} |
| Button | Accept invitation | قبول الدعوة |
| Footnote | This invitation expires on {date}. Not expecting it? You can ignore it. | تنتهي الدعوة في {date}. لم تكن تتوقعها؟ يمكنك تجاهلها. |

User-supplied `{message}` is escaped, length-limited, and shown as a quote (anti-phishing).

### 13.4 Security alert: account locked / new sign-in

| Part | EN | AR |
|---|---|---|
| Subject (lockout) | We paused sign-ins to your account | أوقفنا تسجيل الدخول إلى حسابك مؤقتاً |
| Body | We saw several failed sign-in attempts on {date} from around {approxLocation}. For your safety, sign-ins are paused for {minutes} minutes. | لاحظنا عدة محاولات دخول فاشلة في {date} من منطقة قريبة من {approxLocation}. حفاظاً على أمانك، أوقفنا الدخول مدة {minutes} دقيقة. |
| Button | Reset password | إعادة تعيين كلمة المرور |
| Footnote | If this was you, just wait and try again. | إن كنت أنت، انتظر قليلاً ثم حاول مجدداً. |
| Subject (new device, optional P0) | New sign-in to your Rasad account | تسجيل دخول جديد إلى حسابك في رصد |

Also: password changed confirmation, email changed (sent to old + new address), MFA enabled/disabled — same template family.

### 13.5 Weekly digest (P1+, opt-in by default for owners; easy unsubscribe)
Structure: greeting · "This week at a glance" (3–5 Stat rows with deltas, text + arrow + color) · "Next best action" (one) · wins (celebrate real improvements) · watch-outs (gentle, with fix) · footer (manage notifications, unsubscribe).

| Part | EN | AR |
|---|---|---|
| Subject | Your week in search: {siteName} | أسبوعك في البحث: {siteName} |
| Preheader | {topChange} | {topChange} |
| Section | This week at a glance | نظرة سريعة على أسبوعك |
| NBA | One thing to do next | خطوة واحدة تالية |
| Empty week | Quiet week — no big changes. That's often good news. | أسبوع هادئ بلا تغييرات كبيرة، وهذا غالباً خبر جيد. |

Never invent deltas; if data missing, say "No data this week because {reason}".

### 13.6 Other notification emails (inventory; copy written when phase ships)
Audit finished (P1) · Crawl failed (P1) · GSC disconnected (P2) · Rank drop alert (P2/P5) · AI visibility change (P3) · BYOK key invalid/over cap (P3) · Report scheduled delivery (P4) · Low credits (display-only trigger from API) · Payment receipt/failed/renewal reminder (when billing ships; renewal reminder before charge, timing TO VERIFY legally) · Data export ready · Account deletion requested/completed.

---

## 14. Message catalog seed

### 14.1 Conventions
- Format: ICU MessageFormat; files `packages/i18n/messages/{locale}/{namespace}.json` (path TO VERIFY with T0.10 plan). Default locale `ar`; fallback `en`; missing key in CI = build failure (both locales must have every key).
- Key pattern: `{area}.{screen}.{element}[.{state|variant}]`, lowerCamel segments, max depth 5. Areas: `common, nav, auth, invite, onboarding, today, sites, settings, members, credits, admin, system, errors, email, a11y, marketing, tools`.
- Never concatenate strings; use placeholders. Names, emails, URLs, domains, numbers wrapped in `<bdi>` at render. Plurals via ICU with all Arabic CLDR categories.
- Each key may have a `description` for translators (context, max length, where shown).
- Lint: no hard-coded user-visible strings in JSX (ESLint rule), unused keys report.

### 14.2 Seed keys (P0) — besides those defined inline in Part 2 §10

| Key | EN | AR |
|---|---|---|
| common.appName | Rasad | رصد |
| common.continue | Continue | متابعة |
| common.back | Back | رجوع |
| common.cancel | Cancel | إلغاء |
| common.save | Save | حفظ |
| common.saving | Saving… | جارٍ الحفظ… |
| common.saved | Saved | تم الحفظ |
| common.delete | Delete | حذف |
| common.archive | Archive | أرشفة |
| common.restore | Restore | استعادة |
| common.undo | Undo | تراجع |
| common.retry | Try again | حاول مجدداً |
| common.close | Close | إغلاق |
| common.copy | Copy | نسخ |
| common.copied | Copied | تم النسخ |
| common.learnMore | Learn more | اعرف المزيد |
| common.comingSoon | Coming soon | قريباً |
| common.optional | Optional | اختياري |
| common.required | Required | مطلوب |
| common.search | Search | بحث |
| common.loading | Loading… | جارٍ التحميل… |
| common.showPassword | Show password | إظهار كلمة المرور |
| common.hidePassword | Hide password | إخفاء كلمة المرور |
| common.referenceId | Reference: {id} | المرجع: {id} |
| common.or | or | أو |
| nav.today | Today | اليوم |
| nav.sites | Sites | المواقع |
| nav.geo | AI visibility | الظهور في الذكاء الاصطناعي |
| nav.reports | Reports | التقارير |
| nav.credits | Credits | الرصيد |
| nav.settings | Settings | الإعدادات |
| nav.help | Help | المساعدة |
| nav.more | More | المزيد |
| nav.admin | Admin | الإدارة |
| nav.skipToContent | Skip to main content | انتقل إلى المحتوى الرئيسي |
| nav.collapseSidebar | Collapse sidebar | طيّ الشريط الجانبي |
| nav.expandSidebar | Expand sidebar | توسيع الشريط الجانبي |
| nav.commandPalette | Search or jump to… | ابحث أو انتقل إلى… |
| nav.workspaceSwitcher | Switch workspace | تبديل مساحة العمل |
| nav.createWorkspace | Create workspace | إنشاء مساحة عمل |
| nav.notifications | Notifications | الإشعارات |
| nav.profileMenu | Account menu | قائمة الحساب |
| nav.logout | Log out | تسجيل الخروج |
| settings.theme.system | Match system | حسب النظام |
| settings.theme.light | Light | فاتح |
| settings.theme.dark | Dark | داكن |
| settings.motion.reduce | Reduce motion | تقليل الحركة |
| settings.density.comfortable | Comfortable | مريح |
| settings.density.compact | Compact | مضغوط |
| roles.owner | Owner | مالك |
| roles.admin | Admin | مسؤول |
| roles.editor | Editor | محرّر |
| roles.viewer | Viewer | مُشاهد |
| errors.network | We couldn't connect. Check your internet and try again. | تعذّر الاتصال. تحقّق من الإنترنت وحاول مجدداً. |
| errors.unknown | Something went wrong. Please try again. | حدث خطأ ما. حاول مجدداً. |
| errors.sessionExpired | Your session ended. Please log in again. | انتهت جلستك. سجّل الدخول مجدداً. |
| errors.forbidden | You don't have permission to do that. | ليست لديك صلاحية لهذا الإجراء. |
| errors.notFound | We couldn't find that. | لم نعثر على ما تبحث عنه. |
| errors.rateLimited | Too many requests. Try again in {seconds}s. | طلبات كثيرة. حاول بعد {seconds} ث. |
| errors.validation.required | This field is required. | هذا الحقل مطلوب. |
| errors.validation.tooLong | Use {max} characters or fewer. | استخدم {max} حرفاً أو أقل. |
| errors.validation.tooShort | Use at least {min} characters. | استخدم {min} حرفاً على الأقل. |
| errors.validation.url | Enter a full web address, like https://example.com | أدخل عنواناً كاملاً مثل https://example.com |
| errors.validation.email | Enter a valid email address. | أدخل بريداً إلكترونياً صحيحاً. |
| errors.unsavedChanges | You have unsaved changes. Leave anyway? | لديك تغييرات غير محفوظة. هل تريد المغادرة؟ |
| system.offline.banner | You're offline. We'll reconnect automatically. | أنت غير متصل. سنعيد الاتصال تلقائياً. |
| system.backOnline | You're back online. | عاد الاتصال. |
| system.maintenance.banner | Scheduled maintenance on {date}. Some features may be unavailable. | صيانة مجدولة في {date}. قد تتوقف بعض الميزات. |
| a11y.loading | Content is loading | يجري تحميل المحتوى |
| a11y.newToast | New notification | إشعار جديد |
| a11y.scoreRing | Score {value} out of 100 | الدرجة {value} من 100 |
| a11y.delta.up | Up {value} | ارتفاع بمقدار {value} |
| a11y.delta.down | Down {value} | انخفاض بمقدار {value} |
| a11y.externalLink | Opens in a new tab | يفتح في علامة تبويب جديدة |
| marketing.cta.startFree | Start free | ابدأ مجاناً |
| marketing.cta.checkSite | Check your site | افحص موقعك |
| marketing.cta.login | Log in | تسجيل الدخول |
| tools.urlInput.placeholder | yourwebsite.com | yourwebsite.com |
| tools.result.trackCta | Track this over time | تابع هذا مع الوقت |

Total seed keys: ~80 here + ~90 inline in Part 2 §10 = ~170 P0 keys. Arabic copy requires native-speaker review before launch (Part 1 §1).

### 14.3 Full P0 seed catalog (added 2026-12-03)
The complete seed now lives in `catalog-seed/` (generated from §10/§13/§14 tables + `catalog-seed/extra_keys.tsv`): **541 keys in 30 namespaces** (incl. free-trial and identity empty-state keys), `ar` + `en` complete; `fr, es, tr, ur, id, de, pt-BR, hi` present as `null` placeholders (fallback rules in global-user-copy-system.md §6). Human-readable table: `catalog-seed/ALL-KEYS.md`. Covers every P0 screen, MFA/passkeys, emails (subject/preheader/body/button/footnote), errors (API error codes + validation), empty states, toasts, in-app notifications, consent banner, help, command palette, admin, system pages and a11y labels. Writing rules: global-user-copy-system.md.
