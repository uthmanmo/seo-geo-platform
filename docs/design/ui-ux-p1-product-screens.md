# Product screens after P0: wireframe-level specs (draft 2026-12-05)

Status: DRAFT written by the assistant under Othman's WhatsApp instruction of 2026-12-05 09:15 ("fill what is missing and strengthen the weak parts to global standards"). It extends the outline rows in `ui-ux-brand-content-spec-v1-part2.md` §11. It edits nothing existing. Nothing here is built, and no screen is shown to users until its phase ships.

Rules that apply to every screen below (from Part 1 §1 to §2 and Part 2 §9.5):

- No hype, no fake claims, no manipulative patterns (no fake urgency, no blurred teaser data, no pre-ticked upsells, no guilt copy).
- Every number comes from real data or is labelled. Estimates say "estimate" and name the source. Provider data carries its provenance label (Z0 provenance tables).
- Arabic is the default language and is written natively, not translated. Every Arabic string below is a DRAFT FOR NATIVE REVIEW (see `ui-ux-supplement-standards-fonts-review.md` §4). English is the second language.
- Prices, limits and credit costs are read from config. This file never states a price or a quota. Where a number appears as `{n}` it is a placeholder.
- Layout uses logical CSS only. Direction icons mirror. Charts always have a table alternative.
- Phase mapping follows the execution plan (`docs/specs/search-visibility-execution-plan.md`): Z0 foundation, Z1 client data (GSC, GA4, Bing, CSV), Z2 audit and performance, Z3 AEO and GEO readiness, Z4 reports and alerts, Z5 zero-cost GEO, Z6 content depth and Arabic, Z7 links and competitors (free part), Z8 local (free part). The P-numbers in Part 2 §11 are older. Where they differ, the execution plan wins for ordering.

## 0. The five states, made concrete

Part 2 §9.5 defines the pattern. This table fixes the wording rules so screens stay consistent.

| State | Must show | Must not show |
|---|---|---|
| Loading | Skeleton of the final layout. Progress with real counts for long jobs ("412 of 1,030 pages") | A fake percentage bar. A spinner alone after first paint |
| Empty | One sentence of what this screen is for, one primary action, one secondary link to help | A demo dataset that looks like the user's data |
| Error | What failed in plain words, what the user can do, Retry, request ID that can be copied. User input is kept | Stack traces, vendor names the user does not need, blame |
| Partial | What is available, what is limited and why (plan, permission, quota, provider down, data not yet synced), the honest way forward | A blurred or locked fake preview |
| Success | Inline confirmation. Milestones get one quiet confirmation, once | Confetti loops, streak pressure |

Shared copy (AR / EN):

| Key | AR (draft) | EN |
|---|---|---|
| retry | إعادة المحاولة | Try again |
| request_id | رقم الطلب: {id} | Request ID: {id} |
| data_as_of | آخر تحديث: {time} | Updated {time} |
| estimate_label | تقدير | Estimate |
| source_label | المصدر: {name} | Source: {name} |
| not_connected | غير متصل | Not connected |
| sync_pending | جارٍ جلب البيانات، قد يستغرق هذا بعض الوقت | Fetching data. This can take a while |

## 1. Site overview (Z1 to Z2)

Purpose: one page that says how a site is doing in Google search and in AI answers, and what to do next. Route: `/w/[ws]/sites/[siteId]`.

Wireframe (top to bottom):

1. Header: domain, verification chip (verified / pending / archived), last sync time, actions menu (re-verify, archive).
2. Three score rings: Technical, Content, AI readiness. Each ring shows a number only when its inputs exist. Otherwise it shows "Not measured yet" and a link to the missing step. Scores come from configured score formulas (Z0 score configs); the ring links to "How this is calculated".
3. Next best action: one card, one action, with the reason and the evidence link. Never more than one primary.
4. Stat row: clicks, impressions, average position, from Search Console, with the date range and "Updated {time}". Hidden entirely, with a connect card, if Search Console is not connected.
5. What changed since the last run: list of diff chips (new issue, fixed issue, score moved). Each chip links to its detail.
6. Recent activity: crawls, syncs, reports.

States:

| State | Behaviour |
|---|---|
| Loading | Ring, card and stat skeletons. Rings do not count up until real data arrives |
| Empty (verified, no data yet) | "No data yet. Run your first audit or connect Search Console." Two actions, audit first |
| Empty (pending verification) | Verification steps shown inline instead of data. Nothing is crawled before ownership is verified |
| Error | Per-card errors. One failing card never blanks the page |
| Partial | Example: audit done, Search Console not connected. Show the audit rings, show a connect card where clicks would be, say what connecting adds |
| Success | Rings with numbers, delta chips only where a previous run exists |

Copy (AR draft / EN):

| Key | AR | EN |
|---|---|---|
| score_technical | الأداء التقني | Technical |
| score_content | المحتوى | Content |
| score_ai | جاهزية الذكاء الاصطناعي | AI readiness |
| not_measured | لم يُقَس بعد | Not measured yet |
| how_calculated | كيف تُحسب هذه الدرجة؟ | How is this score calculated? |
| next_action | الخطوة التالية | Next step |
| empty_title | لا توجد بيانات بعد | No data yet |
| empty_body | شغّل أول فحص أو اربط Search Console لنبدأ. | Run your first audit or connect Search Console to get started. |
| since_last | منذ آخر فحص | Since the last audit |

Validation: none (read-only). Accessibility: each ring has a text equivalent ("Technical score 72 out of 100, up 4 since the last audit"); delta is never conveyed by color alone. Analytics: view, next-action click, connect click (counts only, no domain names).

## 2. Audits (Z2)

### 2.1 Audit summary
Purpose: crawl result grouped by severity. Wireframe: score ring, severity tabs (Errors, Warnings, Notices) with counts, issue list (title, affected count, change since last), crawl facts (pages crawled, pages blocked, duration, user agent), "Start new audit" button with the cost chip if the plan uses credits.

| State | Behaviour |
|---|---|
| Loading / running | Live counts from the job ("412 of 1,030 pages"). Total may be an estimate and is labelled so. Cancel button |
| Empty | "No audit yet." Primary action: start audit. Shows the scope that will be used |
| Error | Reason code in words (site unreachable, robots blocked us, rate limited by the site, timeout). What to try. Credits are not charged for a failed run (rule to confirm with the billing ADR, UNVERIFIED) |
| Partial | Crawl hit the page limit: "We checked {n} pages, the limit for this run. {m} more were found." Offers to raise the limit only if the plan allows it |
| Success | Issues listed, sorted by severity then affected count |

Copy: AR "ابدأ فحصًا جديدًا" / EN "Start a new audit"; AR "فحصنا {n} صفحة" / EN "We checked {n} pages"; AR "الأخطاء" "التحذيرات" "الملاحظات" / EN Errors, Warnings, Notices.

### 2.2 Issue detail
Wireframe: title, why it matters (two sentences, plain words), how to fix (steps, code sample with copy button), affected URLs table (virtualised, sortable, CSV export), actions: Mark fixed, Ignore (with optional note), Create task (when tasks exist). "Mark fixed" does not change the score; only a new crawl does, and the page says so.

States: Loading skeleton table; Empty (issue no longer found: "Fixed in the last audit"); Error with retry; Partial (list capped at {n} rows, export has all); Success.

Copy: AR "لماذا يهم هذا؟" "كيف تصلحه؟" "الصفحات المتأثرة" / EN Why it matters, How to fix it, Affected pages.

Validation: ignore note max 280 characters, plain text, counted in code points not bytes.

### 2.3 Page detail
Tabs: Issues, Meta, Headings, Links, Schema, Performance, AI crawler access. Performance shows field data only when a source exists (CrUX or Search Console, availability UNVERIFIED) and says "Lab data" or "Field data" on every number. The AI crawler tab shows, per bot, whether robots.txt allows it, from the fetched file only.

States: as 2.2. Partial example: "Field data is not available for this page (too little traffic)".

### 2.4 Crawl settings
Form: scope (whole site, subfolder), page limit, schedule (off, weekly, monthly), respect robots.txt (on, and turning it off needs a typed confirmation and is allowed only for verified sites), staging basic-auth (stored encrypted, never shown again), user agent (read-only text). Cost chip updates as the limit changes.

Validation (AR / EN):

| Field | Rule | Error |
|---|---|---|
| Page limit | integer from 1 to plan max | AR "اختر رقمًا بين 1 و{max}" / EN "Choose a number from 1 to {max}" |
| Subfolder | starts with `/`, no spaces, max 200 characters | AR "يجب أن يبدأ المسار بـ /" / EN "The path must start with /" |
| Basic-auth user and password | both or neither | AR "أدخل الاثنين أو اتركهما فارغين" / EN "Fill both or leave both empty" |

## 3. GEO readiness (Z3)

Purpose: can AI systems read, trust and cite this site? Checklist cards, each with pass, fail or unknown, evidence (the fetched URL and the line that decided), and a fix. Cards: AI crawler access per bot, llms.txt presence (it is a proposal, not a standard; the card says "optional" and cites no benefit), structured data, authorship and about pages, answer-ready content structure, freshness signals.

Honesty rule: this screen reports what is on the site. It never says a change "will increase" AI mentions. Copy says "may help" at most, and only where a source is cited.

| State | Behaviour |
|---|---|
| Loading | Card skeletons, each filling in as its check finishes |
| Empty | "Run a readiness check" with the list of what is checked |
| Error | Per card. "We could not fetch robots.txt (timed out). Try again" |
| Partial | Some checks unknown: shown as "Unknown" with the reason, not as pass |
| Success | Counts of pass, fail, unknown at the top |

Copy: AR "جاهزية الذكاء الاصطناعي" / EN AI readiness; AR "ناجح" "فاشل" "غير معروف" / EN Pass, Fail, Unknown; AR "الدليل" / EN Evidence.

## 4. Rankings (Z1 Search Console rank mode, later providers)

Purpose: where tracked queries appear. First source is Search Console average position, which is an average and not a live rank. The page says so in a persistent note: AR "هذا متوسط الموضع من Search Console وليس ترتيبًا مباشرًا" / EN "This is average position from Search Console, not a live rank".

Wireframe: filters (date range, country, device), table (query, clicks, impressions, CTR, position, change chip, sparkline with table alternative), distribution chart (1 to 3, 4 to 10, 11 to 20, 21+), tag filter.

| State | Behaviour |
|---|---|
| Loading | Table skeleton |
| Empty (not connected) | Connect Search Console card with the scopes explained in plain words before any redirect |
| Empty (connected, no data) | "Search Console has no data for this range" and the usual two-to-three day delay note (delay length UNVERIFIED, read from Google docs before shipping the text) |
| Error | Token expired: "Reconnect Search Console". Quota: "Google is limiting requests. Try later" |
| Partial | Date range partly outside available data: show the covered part, label the gap |
| Success | Table and chart |

Validation: tag names 1 to 40 characters, no commas.

## 5. Keywords (Z6, provider-dependent)

Wireframe: search box, filter chips (intent, country, language), table (keyword, volume, difficulty, intent, source), detail drawer (Arabic spelling variants grouped, SERP features if the provider gives them), add-to-list.

Rules: volume and difficulty are provider estimates and always show the source and date. If no provider is configured the screen shows only keywords from the user's own Search Console data and says so; it does not show empty provider columns.

States: Loading skeleton; Empty ("Add a seed keyword or connect Search Console"); Error (provider failure with plain reason, no vendor jargon); Partial ("Volume is unavailable for {n} keywords"); Success.

Copy: AR "الكلمات المفتاحية" "الحجم" "الصعوبة" "النية" / EN Keywords, Volume, Difficulty, Intent. AR "تقدير من {source}" / EN "Estimate from {source}".

Validation: seed keyword 1 to 100 characters after trimming; Arabic diacritics and tatweel are normalised for matching but the original is shown.

## 6. Backlinks (Z7, free part first)

Wireframe: overview stats (referring domains, new, lost), table of referring domains, anchor text table, snapshot selector (data comes in dated snapshots from the free sources, so the page shows the snapshot date, not "live").

Rules: authority numbers from free graphs are approximations and are labelled "approximate authority, source {name}". There is no "toxic score". If a heuristic flags a link, the label is "Needs review" with the rule that matched.

States: Loading; Empty ("No backlink data yet. Link data comes from Search Console and public link graphs"); Error; Partial (one source failed, others shown with a notice); Success.

Copy: AR "النطاقات المُحيلة" / EN Referring domains; AR "تحتاج مراجعة" / EN Needs review.

## 7. GEO visibility (Z5)

Prompt sets: table of prompts (text, language, dialect, market, engines), add prompt (1 to 300 characters), CSV import with a dry-run preview and per-row errors. Dialect list: Gulf, Egyptian, Levantine, Maghrebi, Modern Standard.

Dashboard: mention rate and citation rate per engine, over time, with the number of runs next to every rate ("mentioned in 3 of 5 runs"). Variance is shown, never a single bare percentage. Engines that were not run are not drawn as zero.

Answer viewer: the stored answer, mentions highlighted, cited sources listed, run history, diff between two runs. Each answer shows engine, model name and date, and the capture method (API, or user-assisted capture).

| State | Behaviour |
|---|---|
| Loading | Skeleton, run progress with real counts |
| Empty | "Add prompts to see whether AI answers mention your site" and the plan limit for prompts from config |
| Error | Per engine: key invalid, quota reached, engine unavailable. Other engines still show |
| Partial | Free-tier engine limits explained: "Gemini free tier allows {n} runs a day" (value from provider config, UNVERIFIED until read) |
| Success | Rates with run counts |

Copy: AR "ذُكر الموقع في {k} من {n} تشغيلات" / EN "Mentioned in {k} of {n} runs"; AR "الإجابات قد تختلف من مرة لأخرى" / EN "Answers can differ from run to run".

## 8. Reports (Z4)

Builder: widget library (score summary, stats, issues, rankings, notes), drag to arrange, live preview, theme (white-label only when agency features exist). Export to PDF must pass the Arabic PDF test (right-to-left, joined letters, mixed numerals) before the button is enabled.

Schedules: frequency, recipients (typed emails, each validated, max {n}), format. Sending requires the mail provider to be configured; if it is not, the schedule form shows "Email is not set up for this workspace" and saves nothing.

Share links: expiring, revocable, show-who-can-open text. Never created without the user choosing an expiry.

States: Loading; Empty ("No reports yet. Start from a template"); Error (PDF failed, with request ID); Partial (some widgets had no data, the report marks them "No data for this period" instead of omitting them silently); Success (download link, share state).

Validation: report name 1 to 80; recipient list each address valid, duplicates removed with a notice; expiry from 1 day to {max} days.

Copy: AR "تصدير PDF" "جدولة" "رابط مشاركة" / EN Export PDF, Schedule, Share link; AR "ينتهي الرابط في {date}" / EN "This link expires on {date}".

## 9. Billing and plans (only when payments ship; needs Othman's accounts first)

Not built before a payment provider exists and Othman approves it (ADR-009 decision 5). Spec so the shape is ready.

Wireframe: current plan card (name, renewal date, what is included, all from config), usage meters (credits, sites, prompts) with exact numbers, plan comparison (prices from config, tax shown as the provider reports it, none invented), payment method (provider-hosted element, no card data in our pages), invoices table (download), billing details (name, address, tax ID), cancel.

Rules from the brand guardrails: cancel is as easy as sign-up (same number of steps, no dark patterns, no retention maze); the cancel page states exactly what ends and when, and what data stays; no pre-selected add-ons; no countdown timers; downgrade effects are listed before confirm.

| State | Behaviour |
|---|---|
| Loading | Skeleton |
| Empty (no plan, trial) | Trial status and end date, plans listed without pressure |
| Error | Payment failed: reason from provider in plain words, how to fix, what happens and when if not fixed |
| Partial | Provider unreachable: show last known plan labelled with its date, disable changes |
| Success | Inline confirmation with what changed and the effective date |

Copy: AR "إلغاء الاشتراك" / EN Cancel subscription; AR "سينتهي اشتراكك في {date}" / EN "Your plan ends on {date}"; AR "فشل الدفع" / EN Payment failed.

Validation: tax ID format depends on country and is validated only when a source for that format has been read (UNVERIFIED per country); otherwise accepted as free text with a length limit of 40.

## 10. Open items

- Every Arabic string above needs native review before use.
- Credit costs, plan limits and prices are config and TO DECIDE by Othman.
- No screen here has been seen in a browser. A real-browser visual check is not done (Othman: not now).
- Failed-run credit refunds, search-console data delay, free-tier engine limits and per-country tax ID formats are UNVERIFIED.
