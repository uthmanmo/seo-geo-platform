> **نسخة موحّدة مصحّحة (v2) بتاريخ 2026-12-06. الأصل `file-144d8bda.md` لم يُمس ولا يُحذف (C16). النص الأصلي كاملًا بالأسفل، مع قسم «تصحيحات v2» الملزم أولًا.**
> **القرارات:** «كلها موافق» (15:04، 6 ديسمبر 2026) على D-01..D-31؛ قيم D-05 وD-13..D-18 وD-20..D-22 مطلوبة.
> **التعديلات النصية:** Z0-Z8 صارت DS0-DS8 (D-01)؛ فقرة «ما نعد به» وُسمت ممنوعة الاستخدام (N08). كل بند `TO VERIFY` باقٍ كما هو في القسم (د).
> **ما بقي مقترحًا:** الخطة كلها Draft وأرقام المصادر والحدود والأسعار غير معتمدة قبل إغلاق بنودها.

---

## تصحيحات v2 (تغلب على النص الأصلي عند التعارض)

| بند               | التصحيح                                                                                                                                     | المصدر               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| N01 ترقيم         | P0-P7 هو الترقيم التنفيذي، المراحل DS0-DS8، ملاحظات المراجعة RF1-RF9، F0-F4 تبقى (في قاعدة البيانات)، Z.x تاريخية في STATE.md               | D-01 معتمد           |
| N02 قسم 0.4       | كل TRG إشعار للمالك فقط؛ لا تبديل ولا صرف بدون قرارك. الشرط المركب يُترك قاعدة قابلة للضبط أو يُشال بعد تحديد القيم. لا ينفّذ التبديل التلقائي | ADR-009 قرار 3 و5    |
| N03 قسم 0.5/8.1   | Gemini المجاني = قياس بدون بحث حي (grounding) وبـprompts عامة فقط؛ الـgrounding يحتاج حسابًا مدفوعًا بقرارك. أعد قراءة الشروط قبل P3-01       | D-10 معتمد           |
| N04 قسم 1.1/1.9   | الجلب لمواقع موثّقة فقط؛ جلب المنافسين مؤجل لميزة مستقلة بـADR وقانوني                                                                       | D-11 معتمد           |
| N05               | لا موافقات Google قبل دومين حي: دومين ثم شروط وخصوصية ثم تقديم الطلبات                                                                      | ADR-009 قرار 6، D-19 |
| N06 قسم 16.2 وب-5 | `retention_until` معناها: أرشفة (إخفاء من الواجهة والAPI والمعالجة) لا حذف فيزيائي                                                          | C16، D-04            |
| N07               | الترتيب المرجع P: التدقيق P1 قبل GSC P2 (الأصل ج Z1 قبل Z2 يُهمل)                                                                            | D-27 معتمد           |
| N08               | فقرة «ما نعد به» ممنوعة حتى التحقق                                                                                                          | ADR-009 قرار 4       |
| N09               | هذا الملف هو المرجع الموحد للأقسام 0-16؛ الـaddendum مرجع لأ-د فقط ولا تُنقل نسختان                                                          | —                    |
| N10               | قسم 10: بدائل تُقرأ فقط لو تغيّر ADR-010؛ المعتمد ADR-003 (pg-boss) وADR-006 (البريد) وADR-010 (VPS+Postgres)                                 | ADRs                 |
| N11               | أسماء الجداول تتبع المبني (انظر `spec-to-repo-schema-v3.md`)؛ لا جدول قبل الشريحة التي تحتاجه                                               | execution-rules §8   |
| N12               | مرجع «ج-3» و«أ» في 5.1/5.8/8.1 يقرأ: ترتيب الترقيات المدفوعة بقرار المالك #30                                                               | —                    |
| Gemini            | لا grounding بحث حي في الطبقة المجانية                                                                                                      | N03                  |

---

# خطة «Zero-Cost First» لمصادر البيانات — منصة رصد (Rasad)

> **الملف:** `docs/specs/zero-cost-data-plan.md`
> **المرجع:** `docs/specs/search-visibility-spec.md` (الأقسام A / B / C / D)
> **تاريخ الإعداد:** 2026-12-04 · **الحالة:** Draft للمراجعة (التقني + القانوني + الـOwner)
> **القيد:** لا تعديل على جداول P0؛ جداول جديدة فقط ببادئة `sv_`.

---

## 0. قواعد الخطة

### 0.1 تعريف «مجاني» (٥ مستويات — كل مصدر يُوسَم بواحد)

| الوسم  | المعنى                                                          | مثال                                | ملاحظة تشغيلية                                                      |
| ------ | --------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------- |
| **F0** | Open data / Open-source — لا حصص ولا حساب                       | Lighthouse، schema.org vocabulary   | التكلفة الوحيدة: compute + صيانة. **الترخيص يُفحص**                  |
| **F1** | **Client-Owned** — API مجاني للعميل نفسه، نقرأه بتفويضه (OAuth) | Search Console، GA4، Bing Webmaster | أقوى مصدر: بيانات حقيقية، بتكلفة صفر علينا                          |
| **F2** | Free tier دائم عند مزوّد (بحصص)                                  | PageSpeed Insights، Gemini API      | **الحصص والشروط `TO VERIFY`**؛ قد تتغير، وقد تمنع الاستخدام التجاري |
| **F3** | Trial / credits / eval-only                                     | مفاتيح تجريبية                      | **لا يُبنى عليها إنتاج**                                             |
| **F4** | Self-hosted — البرنامج مجاني لكن الـcompute علينا               | نماذج open-source على سيرفرنا       | «مجاني» اسمياً؛ تُحسب تكلفته في `sv_provider_usage`                   |

### 0.2 تصنيف المخاطر القانونية/التشغيلية

| الرمز  | المعنى                                                                     | القرار                                                 |
| ------ | -------------------------------------------------------------------------- | ------------------------------------------------------ |
| **R0** | واجهة رسمية/بيانات مرخّصة، استخدامنا ضمن الشروط                             | مسموح                                                  |
| **R1** | مسموح لكن بشروط (attribution، non-commercial، حد استخدام، ترخيص copyleft…) | مسموح بعد مراجعة بند الشرط                             |
| **R2** | منطقة رمادية (endpoint غير موثّق، شروط غامضة)                               | **Feature flag = OFF** حتى مراجعة قانونية؛ لا يدخل MVP |
| **R3** | مخالف للشروط أو مخاطرة قانونية عالية                                       | **ممنوع** (يُدرَج في سجل الاستبعاد 0.3)                  |

> هذا المستند **ليس استشارة قانونية**. أي مصدر R1/R2 يحتاج مراجعة قانونية قبل الإنتاج.

### 0.3 سجل الاستبعاد (مصادر لن نبنيها)

| المصدر/الأسلوب                                                                                    | السبب                                                                                                                                                           | الحالة                                    |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| **Scraping مباشر لصفحات Google SERP** (طلبات آلية أو headless أو proxies)                         | مخالفة شروط الاستخدام (`TO VERIFY`: https://policies.google.com/terms)؛ وGoogle ترفع دعاوى ضد من يتجاوز حمايتها — انظر 5.2                                      | **R3 — ممنوع**                            |
| **Google Custom Search JSON API**                                                                 | ✔ مغلق أمام العملاء الجدد، وموعد الإيقاف للقائمين 2027-01-01 (https://developers.google.com/custom-search/v1/overview). كما أن نتائجه لا تساوي ترتيب google.com | **مستبعد**                                |
| **Bing Search APIs**                                                                              | ✔ أُوقفت في 2025-08-11 (https://learn.microsoft.com/en-us/lifecycle/announcements/bing-search-api-retirement)                                                    | **مستبعد**                                |
| **مكتبات غير رسمية لـGoogle Trends** (مثل pytrends)                                               | لا endpoint رسمي لها؛ الـAPI الرسمي حاليًا Alpha محدود (4.3)                                                                                                     | **R2 — OFF**                              |
| **أتمتة واجهات ChatGPT/Gemini/Perplexity/Claude/Copilot** (browser automation على واجهة المستخدم) | مخالفة محتملة لشروط كل منتج؛ هشاشة؛ نتائج غير قابلة للتدقيق                                                                                                     | **R3 — ممنوع**                            |
| **Scraping أدوات SEO المدفوعة** (Semrush/Ahrefs/Moz/Similarweb…)                                  | مخالفة شروط + مخاطر قانونية                                                                                                                                     | **R3 — ممنوع**                            |
| **Scraping Reddit/Quora/منتديات** خارج الـAPI الرسمي أو بدون سماح robots                          | مخالفة شروط/دعاوى معروفة (`TO VERIFY` لكل موقع)                                                                                                                 | **R3**                                    |
| **Scraping Google Maps / Google Business** من الواجهة                                             | مخالفة شروط                                                                                                                                                     | **R3**                                    |
| **Google Indexing API لصفحات عادية**                                                              | موثقة لأنواع محددة فقط (JobPosting/BroadcastEvent — `TO VERIFY`: https://developers.google.com/search/apis/indexing-api/v3/quickstart)                          | **R3 — لا نستخدمه لغير الأنواع المسموحة** |
| **wkhtmltopdf**                                                                                   | مشروع مؤرشف؛ أمان وتشبيك عربي ضعيف (`TO VERIFY`)                                                                                                                | مستبعد                                    |

### 0.4 «Triggers» التبديل للمدفوع — المعاملات (لا أرقام مخترعة)

كل مصدر يحمل **trigger** مكوَّن من رموز التالية. **قيم العتبات قرارات تجارية يحددها الـOwner** وتُخزَّن في `sv_provider_policies` (انظر ب-5)، ولا تُكتب في الكود:

| الرمز         | الشرط (يُقيَّم يوميًا)                                                                          | المعامل                                     |
| ------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `TRG-CLIENTS` | عدد العملاء المدفوعين ≥ حد                                                                  | `T_clients[category]`                       |
| `TRG-MRR`     | الدخل الشهري المتكرر ≥ حد، **أو** تكلفة البديل المدفوع ≤ نسبة معلنة من الدخل المنسوب للميزة | `T_mrr[category]`, `T_cost_ratio[category]` |
| `TRG-USAGE`   | استهلاك الحصة المجانية ≥ نسبة لمدة أيام متتالية                                             | `T_util_pct`, `T_util_days`                 |
| `TRG-RISK`    | تغيّر شروط/إيقاف/حظر/دعوى قضائية تمس المصدر                                                  | يدوي أو من `sv_provider_health`             |
| `TRG-QUALITY` | فجوة جودة تسبب شكاوى/إلغاءات (مقياس داخلي)                                                  | `T_quality_gap`                             |

القاعدة: **`switch_to_paid = (TRG-USAGE ∨ TRG-RISK) ∧ (TRG-CLIENTS ∨ TRG-MRR)`**، و`TRG-RISK` وحده يكفي للانتقال لبديل (مجاني آخر أو مدفوع) فورًا.

### 0.5 ما تم التحقق منه فعليًا عند إعداد هذه الخطة (2026-12-04)

> باقي الخطة: روابط توثيق رسمية تُفتح وتُراجع عند التنفيذ؛ كل حد/سعر/شرط = `TO VERIFY`.

1. ✔ Custom Search JSON API مغلق أمام الجدد، إيقاف 2027-01-01 — https://developers.google.com/custom-search/v1/overview
2. ✔ Bing Search APIs أُوقفت 2025-08-11 — https://learn.microsoft.com/en-us/lifecycle/announcements/bing-search-api-retirement
3. ✔ Google Trends API في Alpha لعدد محدود من المختبرين — https://developers.google.com/search/apis/trends
4. ✔ صفحة تسعير Gemini API تُظهر طبقة مجانية بوسم «Content used to improve our products: Yes»، وGrounding with Google Search «غير متاح» في الطبقة المجانية للنماذج المعروضة وقت المراجعة — https://ai.google.dev/gemini-api/docs/pricing (صفحة ديناميكية؛ تُعاد المراجعة قبل التنفيذ)
5. ✔ Google رفعت دعوى ضد SerpApi (ديسمبر 2025) — https://blog.google/innovation-and-ai/technology/safety-security/serpapi-lawsuit/ ؛ وتقارير تفيد بأن محكمة رفضت ادعاءات DMCA (يوليو 2026) — https://www.searchenginejournal.com/court-dismisses-googles-dmca-claims-against-serpapi/583033/ ؛ وGoogle قدّمت شكوى معدّلة (أغسطس 2026، Law360). **الوضع غير محسوم** وهذا ما يجعل الاعتماد على أي SERP vendor مخاطرة مستمرة.

### 0.6 قواعد الترخيص للمكتبات

- **مسموح مبدئيًا:** MIT / BSD / Apache-2.0 / MPL-2.0 (مع قراءة الشروط).
- **مراجعة قانونية:** GPL / LGPL / AGPL (بند الـnetwork use في AGPL قد يمس SaaS).
- **ممنوع:** تراخيص non-commercial أو «research-only» لأي شيء يدخل المنتج.
- حقل `license` لكل مصدر **`TO VERIFY`** في الجدول، ويُسجَّل في `sv_source_licenses` (ب-5).

---

## 1) الزحف وتدقيق المواقع → يخدم A1، B5، C1، C2، C8، A5

> **الحكم:** مغطاة بالكامل مجانًا (F0). التكلفة الفعلية = compute للزحف (انظر الفئة 10).

### 1.1 Crawler ذاتي (Scrapy / Crawlee / Colly أو fetcher مخصص)

- **يخدم:** A1، A5 (جلب صفحات المنافسين المدخلة يدويًا)، B5، C1.
- **القيمة للعميل:** كل فحوصات A1 (status، canonical، hreflang، redirects، عناوين، alt…).
- **الحد المجاني:** F0 — لا حصص. التراخيص `TO VERIFY`: https://github.com/scrapy/scrapy · https://github.com/apify/crawlee · https://github.com/gocolly/colly
- **القيود:** البنية والسرعة علينا؛ rate limit ذاتي؛ User-Agent معرِّف واضح؛ **احترام robots.txt**؛ التحقق من ملكية الدومين (DNS TXT أو ملف) قبل الزحف العميق.
- **المخاطر:** R0 لموقع العميل بعد التحقق؛ R1 لصفحات المنافسين (جلب صفحات عامة محدودة وبـrobots فقط، `TO VERIFY` قانونيًا)؛ حجب WAF.
- **البديل المدفوع:** خدمات crawling مُدارة (`TO VERIFY`).
- **Trigger:** `TRG-USAGE` على compute + `TRG-CLIENTS`.

### 1.2 Headless rendering (Playwright / Puppeteer)

- **يخدم:** A1 (JS rendering)، A2 (mobile checks)، B5 (فحص «بدون JS»)، A9 (PDF).
- **الحد المجاني:** F0 — https://playwright.dev · https://pptr.dev (التراخيص `TO VERIFY`).
- **القيود:** ثقيل على الذاكرة/CPU؛ نحدّه بصفحات P2 فقط (كما في المرجع A1).
- **المخاطر:** R0. تكلفة compute.
- **البديل المدفوع:** خدمات browser مُدارة (`TO VERIFY`).
- **Trigger:** `TRG-USAGE` (وقت CPU) + `TRG-MRR`.

### 1.3 robots.txt parsers

- **يخدم:** A1، B5 (AI crawlers).
- **المصادر:** مرجع المعيار RFC 9309 https://www.rfc-editor.org/rfc/rfc9309 · parser من Google https://github.com/google/robotstxt · Protego https://github.com/scrapy/protego (التراخيص `TO VERIFY`).
- **القيود/المخاطر:** اختلاف التفسير بين المحركات؛ R0.
- **البديل المدفوع:** لا حاجة. **Trigger:** لا يوجد.

### 1.4 Sitemaps

- **يخدم:** A1.
- **المصادر:** بروتوكول https://www.sitemaps.org/protocol.html · parser مثل https://github.com/GateNLP/ultimate-sitemap-parser (**الترخيص `TO VERIFY` — قد يكون copyleft؛ بديله كتابة parser داخلي بسيط**).
- **المخاطر:** R1 (ترخيص المكتبة). **البديل المدفوع:** لا. **Trigger:** لا يوجد.

### 1.5 مكتبات تدقيق open-source

- **يخدم:** A1 (روابط مكسورة، accessibility)، A2.
- **المصادر:** Lighthouse https://github.com/GoogleChrome/lighthouse · Unlighthouse https://github.com/harlan-zw/unlighthouse · linkinator https://github.com/JustinBeckwith/linkinator · axe-core https://github.com/dequelabs/axe-core · Pa11y https://github.com/pa11y/pa11y (التراخيص `TO VERIFY`؛ Pa11y/axe شروط خاصة محتملة).
- **القيود:** لا توجد مكتبة تغطي كل فحوصات A1؛ **نبني rules engine داخليًا** (`sv_issue_types`) ونستعير الأجزاء.
- **المخاطر:** R0/R1. **البديل المدفوع:** لا. **Trigger:** لا يوجد.

### 1.6 استخراج المحتوى + المحتوى المكرر

- **يخدم:** A1 (duplicate)، A5، B5 (chunkability)، C1.
- **المصادر:** Trafilatura https://github.com/adbar/trafilatura · Mozilla Readability https://github.com/mozilla/readability · MinHash/datasketch https://github.com/ekzhu/datasketch (التراخيص `TO VERIFY`).
- **القيود:** جودة الاستخراج للعربية RTL تُختبر داخليًا. **المخاطر:** R1 (ترخيص). **Trigger:** لا يوجد.

### 1.7 hreflang / canonical / redirects

- **يخدم:** A1 (عربي/إنجليزي).
- **المصدر:** قواعد Google الرسمية https://developers.google.com/search/docs/specialty/international/localized-versions — تُشفَّر في `sv_issue_types` كـconfig بنسخة وتاريخ. لا مكتبة OSS معيارية؛ **نبنيها داخليًا**.
- **المخاطر:** تقادم القواعد → تحديث دوري. R0.

### 1.8 فحوصات TLS/HTTPS

- **يخدم:** A1 (mixed content، شهادة).
- **الاختيار:** فحص داخلي بمكتبات TLS القياسية. **لا نعتمد على SSL Labs API** إلا بعد مراجعة شروطه `TO VERIFY` https://www.ssllabs.com/projects/ssllabs-apis/ (R1).

### 1.9 التحقق من ملكية الدومين (للـaudit العميق)

- DNS TXT / ملف / meta tag: **F0**، يقلل المخاطر القانونية. يُخزَّن في `sv_site_verifications` (موجود في المرجع).

---

## 2) الأداء → يخدم A2

> **الحكم:** مغطاة مجانًا بالكامل (F2 + F0)، **بشرط** احترام الحصص (`TO VERIFY`) وعدم توفر بيانات CrUX للمواقع الصغيرة.

### 2.1 PageSpeed Insights API (lab + field)

- **يخدم:** A2.
- **القيمة:** Lighthouse lab + CrUX field مع فرص تحسين، دون بنية.
- **الحد المجاني:** F2 — الحصص/الحاجة لـAPI key `TO VERIFY`: https://developers.google.com/speed/docs/insights/v5/get-started
- **القيود:** حصص يومية/دقيقة؛ زمن تشغيل طويل؛ لا ضمان SLA.
- **المخاطر:** R0؛ تغيّر الحصص.
- **البديل المدفوع:** رفع الحصة عبر Google Cloud (إن وُجد، `TO VERIFY`) أو تشغيل Lighthouse ذاتيًا (2.4).
- **Trigger:** `TRG-USAGE`.

### 2.2 CrUX API (+ History API)

- **يخدم:** A2 (LCP/INP/CLS الميداني + اتجاه تاريخي).
- **الحد المجاني:** F2 — `TO VERIFY`: https://developer.chrome.com/docs/crux/api
- **القيود:** بيانات فقط للـorigins/URLs التي تبلغ عتبة زيارات؛ نافذة 28 يومًا متحركة (`TO VERIFY`).
- **المخاطر:** R0؛ «لا بيانات» حالة طبيعية → UI يعرضها صراحة.
- **البديل المدفوع:** RUM خاص (P3، 2.5) أو خدمات RUM تجارية (`TO VERIFY`).
- **Trigger:** `TRG-QUALITY` (عملاء يطلبون بيانات للصفحات الصغيرة).

### 2.3 CrUX على BigQuery

- **يخدم:** A2 (مقارنة بين origins، تقارير موسّعة).
- **الحد المجاني:** F2 — حصة BigQuery المجانية `TO VERIFY`: https://developer.chrome.com/docs/crux/bigquery · https://cloud.google.com/bigquery/pricing
- **القيود:** يتطلب مشروع GCP؛ تكلفة استعلام فوق الحصة. **R0.** **Trigger:** `TRG-USAGE`.

### 2.4 Lighthouse ذاتي (CLI / Lighthouse CI)

- **يخدم:** A2 (lab) عندما تضيق حصة PSI، وللصفحات تحت authentication (غير مدعوم من PSI).
- **الحد المجاني:** F0 — https://github.com/GoogleChrome/lighthouse
- **القيود:** compute علينا؛ تباين النتائج بين الأجهزة (نثبّت بيئة تشغيل موحدة ونوثّقها).
- **R0.** **Trigger:** `TRG-USAGE` (CPU).

### 2.5 web-vitals JS (RUM) — P3

- **المصدر:** https://github.com/GoogleChrome/web-vitals (F0؛ الترخيص `TO VERIFY`). العميل يثبت snippet فنجمع LCP/INP/CLS لزواره.
- **القيود:** يحتاج ingestion + تخزين (تكلفة infra)، وخصوصية/موافقة زوار (`TO VERIFY` قانونيًا حسب الدول).
- **R1.** **Trigger:** `TRG-CLIENTS` + `TRG-QUALITY`.

### 2.6 Mobile-friendliness

- فحوصات داخلية (viewport، حجم الأهداف اللمسية، قابلية القراءة) عبر Playwright mobile emulation. أداة Google القديمة وحالتها: `TO VERIFY` (لا نعتمد عليها). R0.

---

## 3) بيانات العميل نفسه (Client-Owned — F1) → يخدم A3، A4، A6، A8، A9، B1، C2، C3

> **هذه أهم فئة في الخطة:** بيانات حقيقية من مصدرها، وتكلفتها علينا صفر، والعميل هو من يمنح الإذن. **كل ميزة ممكن نبنيها فوقها نبنيها أولًا.**

### 3.1 Google Search Console API

- **يخدم:** A4 (Rank «GSC Mode»)، A3 (طلب فعلي)، A9، C3 (searchAppearance)، C5 (استعلامات بصيغة سؤال)، A1 (Sitemaps/URL Inspection)، C2 (rich results عبر URL Inspection).
- **القيمة للعميل:** impressions/clicks/CTR/average position للاستعلامات والصفحات والدول والأجهزة؛ حالة الفهرسة؛ حالة rich results لموقعه.
- **الحد المجاني:** F1 — الحصص (QPS، حدود الصفوف لكل طلب، حدود URL Inspection اليومية) `TO VERIFY`: https://developers.google.com/webmaster-tools · https://developers.google.com/webmaster-tools/limits
- **القيود:** المتوسط ليس ترتيبًا لحظيًا؛ تأخر البيانات؛ حد احتفاظ (`TO VERIFY` 16 شهرًا)؛ استعلامات مجهولة الهوية لا تظهر؛ **لا مدينة**؛ يتطلب أن يمتلك العميل الـproperty.
- **المخاطر:** R0. **OAuth verification** لنطاقات حساسة قد يستغرق وقتًا ويتطلب سياسة خصوصية (`TO VERIFY`: https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification). انقطاع التفويض → تدفق إعادة تفويض.
- **البديل المدفوع:** لا بديل مباشر؛ **المدفوع الذي يكمّله هو SERP provider** (5.2) لأن GSC لا يغطي المنافسين ولا كلمات بلا ظهور.
- **Trigger:** لا يوجد (يبقى دائمًا).

### 3.2 GSC Bulk Export → BigQuery (جهة العميل)

- **يخدم:** A9، A4 (تاريخ أطول من نافذة الـAPI).
- **القيمة:** تاريخ بلا حد الصفوف. **الحد المجاني:** تكلفة التخزين/الاستعلام على مشروع العميل `TO VERIFY`: https://support.google.com/webmasters/answer/12918484
- **R0.** إعداد من العميل؛ نوصي به للعملاء الكبار فقط. **Trigger:** `TRG-QUALITY`.

### 3.3 GA4 Data API

- **يخدم:** A9، B1 (AI referral traffic — 8.7)، D2.
- **الحد المجاني:** F1 — نظام الحصص بالـtokens `TO VERIFY`: https://developers.google.com/analytics/devguides/reporting/data/v1 · https://developers.google.com/analytics/devguides/reporting/data/v1/quotas
- **القيود:** sampling/thresholding حسب الإعداد؛ حصص لكل property؛ بيانات من وقت التفعيل فقط.
- **R0.** **البديل المدفوع:** لا؛ للتخزين الكبير BigQuery Export (جهة العميل). **Trigger:** `TRG-USAGE` (حصص property).

### 3.4 Bing Webmaster Tools API

- **يخدم:** A4 (مصدر ثانٍ)، A6 (روابط واردة لموقع العميل — `TO VERIFY` مدى توفرها عبر API)، B1/B5 (`TO VERIFY` هل تتوفر بيانات Copilot/AI عبر API)، 15 (URL submission).
- **الحد المجاني:** F1 — `TO VERIFY`: https://learn.microsoft.com/en-us/bingwebmaster/
- **القيود:** حصة صغيرة لبعض العمليات `TO VERIFY`؛ حصة Bing في السوق العربي `TO VERIFY` (قيمة مضافة محدودة قد تكون).
- **R0.** **Trigger:** لا يوجد.

### 3.5 Google Business Profile APIs

- **يخدم:** A8.
- **الحد المجاني:** F1 — **يتطلب طلب وصول/موافقة** وحصص وسياسات استخدام `TO VERIFY`: https://developers.google.com/my-business
- **القيود:** وقت موافقة غير مضمون؛ حقول محدودة؛ حدود لكل مشروع.
- **المخاطر:** R0 بعد الموافقة؛ **خطر عدم الموافقة** → خطة B: إدخال يدوي/CSV لبيانات الفروع.
- **البديل المدفوع:** لا (بدائل: خدمات Local مدفوعة `TO VERIFY`). **Trigger:** `TRG-RISK`.

### 3.6 Server logs / CDN logs (يرفعها العميل)

- **يخدم:** B5 (زيارات AI crawlers فعليًا)، A1 (crawl budget)، A6 (referrers).
- **الحد المجاني:** F1 (رفع CSV/NDJSON). خدمات CDN (مثل Cloudflare) لها تقارير خاصة بزحف الـAI — `TO VERIFY` التوفر/الخطة.
- **القيود:** عبء على العميل؛ حجم الملفات؛ **خصوصية IPs** (إخفاء/تجزئة عند الاستيراد، `TO VERIFY` قانونيًا).
- **R1.** **Trigger:** `TRG-CLIENTS`.

### 3.7 Yandex Webmaster (إقليمي — اختياري)

- **المصدر:** https://yandex.com/dev/webmaster/ (`TO VERIFY` الجدوى لعملاء المنطقة). **P3.**

---

## 4) الكلمات والأسئلة → يخدم A3، B2، C5، C6

> **حقيقة مهمة:** **لا يوجد مصدر مجاني شرعي لحجم البحث الدقيق/CPC/Difficulty لكل كلمة.** الخطة: (١) الطلب الفعلي من GSC للعميل، (٢) Keyword Planner عند توفره، (٣) **Estimated Demand Index** داخلي معلن الصيغة ومسمّى «تقدير»، (٤) إرجاء المقاييس الدقيقة للمدفوع.

### 4.1 GSC Queries كمصدر طلب وأسئلة

- **يخدم:** A3، C5، B2 (اقتراح prompts).
- **القيمة:** كلمات حقيقية يظهر بها الموقع بالفعل (بما فيها اللهجات)، بما فيها استعلامات بصيغة سؤال.
- **الحد المجاني:** F1 (3.1). **القيود:** فقط ما ظهر للموقع. **R0.** **Trigger:** لا يوجد.

### 4.2 Google Ads API — Keyword Planner

- **يخدم:** A3 (حجم تقريبي، CPC، اقتراحات).
- **الحد المجاني:** F2 — يحتاج حساب Google Ads وdeveloper token وحدود وصول `TO VERIFY`؛ **قد تُعرض الأحجام كنطاقات للحسابات منخفضة الإنفاق** `TO VERIFY`؛ شروط استخدام طرف ثالث وإعادة العرض `TO VERIFY`: https://developers.google.com/google-ads/api/docs/keyword-planning/overview
- **القيود:** عدم وضوح السماح بتجميع بيانات الحجم وإعادة بيعها؛ جودة العربية/اللهجات `TO VERIFY`؛ دمج الكلمات المتقاربة (close variants).
- **المخاطر:** R1 → قرار قانوني قبل الاعتماد. **خطة:** يُربَط بحساب Ads **الخاص بالعميل** (F1) بدل حسابنا إن لزم.
- **البديل المدفوع:** مزوّد keyword metrics (`TO VERIFY`، انظر ب-2).
- **Trigger:** `TRG-QUALITY` + `TRG-CLIENTS`.

### 4.3 Google Trends

- **الرسمي:** ✔ Google Trends API **Alpha لعدد محدود من المختبرين** — يُتقدَّم بطلب: https://developers.google.com/search/apis/trends . بيانات «اهتمام بحثي» نسبي وليست حجمًا مطلقًا.
- **القرار:** نتقدم بطلب الـalpha (F2 إن قُبلنا؛ الشروط `TO VERIFY`). **لا نبني على واجهات غير رسمية (R2 — OFF).**
- **يخدم:** A3 (اتجاه موسمي/نسبي)، C5 (مواضيع صاعدة).
- **Trigger:** لا يوجد (مجاني بطبيعته إن قُبل الطلب).

### 4.4 Google Autocomplete (Suggest)

- **الحقيقة:** لا API عام موثّق ومضمون؛ يُستخدم عبر endpoint غير رسمي. **الشروط والاستقرار `TO VERIFY`.**
- **المخاطر:** **R2 — Feature flag OFF افتراضيًا.** إن أُقرّ قانونيًا لاحقًا: استخدام محدود، user-initiated، cache طويل، rate limit صارم، لا تجميع جماعي، ولا عرضه كـ«بيانات Google».
- **بدائل شرعية لـC5/A3 في MVP:** GSC queries (4.1)، Wikipedia/Wikidata (4.5)، StackExchange (4.7)، توليد تنويعات بـLLM مفتوح (8.4)، ثم PAA من SERP provider عند الدفع.
- **Trigger:** `TRG-RISK` يحسمه (إما اعتماد رسمي أو إلغاء).

### 4.5 Wikipedia / Wikidata

- **يخدم:** A3 (علاقات الكيانات والمواضيع)، C5، B5 (entities)، 8.10.
- **القيمة:** تعريفات وكيانات وروابط `sameAs` وفئات للموضوعات بالعربية.
- **الحد المجاني:** F0/F2 — سياسة User-Agent وحدود المعدّل `TO VERIFY`: https://api.wikimedia.org/wiki/Rate_limits · https://meta.wikimedia.org/wiki/User-Agent_policy ؛ Wikidata SPARQL https://query.wikidata.org/ ؛ بيانات Wikidata CC0 `TO VERIFY`: https://www.wikidata.org/wiki/Wikidata:Licensing
- **القيود:** نص Wikipedia بترخيص CC BY-SA `TO VERIFY` (attribution/share-alike) — نستخدم **البيانات/الروابط** لا النصوص حرفيًا.
- **R1.** **Trigger:** لا يوجد (أو self-host dumps عند ضغط الحصص).

### 4.6 Wikipedia Pageviews API

- **يخدم:** A3 (مؤشر شعبية موضوع — جزء من Demand Index).
- **المصدر:** F2 — `TO VERIFY`: https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/
- **القيود:** يقيس اهتمام الموسوعة لا البحث. **R0/R1.**

### 4.7 مصادر أسئلة مفتوحة

| المصدر                                                                                 | الاستخدام                                                                            | الحالة                  |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------- |
| **Stack Exchange API** https://api.stackexchange.com/docs                              | أسئلة تقنية/مجتمعية؛ الحصص والـattribution `TO VERIFY`                               | R1                      |
| **Stack Exchange data dump** (CC BY-SA، `TO VERIFY`)                                   | تحليل offline للموضوعات                                                              | R1                      |
| **Reddit Data API** https://www.reddit.com/dev/api                                     | الاستخدام التجاري يتطلب موافقة/شروط `TO VERIFY`                                      | **R2 — OFF حتى مراجعة** |
| **Quora**                                                                              | لا API عام                                                                           | **R3**                  |
| **Hugging Face datasets** (TyDi QA، MKQA… تضم العربية) https://huggingface.co/datasets | **تدريب/تقييم** مصنّفات الأسئلة والـintent فقط، لا عرضًا للعملاء؛ التراخيص `TO VERIFY` | R1                      |
| **منتديات عربية**                                                                      | فقط بـAPI رسمي أو سماح صريح في robots/شروط                                           | R2/R3 حسب الموقع        |

### 4.8 YouTube Data API

- **يخدم:** C3 (فيديو)، C5 (أفكار)، A3.
- **الحد المجاني:** F2 — نظام quota units `TO VERIFY`: https://developers.google.com/youtube/v3 ؛ سياسات المطوّر على التخزين/العرض `TO VERIFY`: https://developers.google.com/youtube/terms/developer-policies
- **القيود:** حد يومي صغير نسبيًا (`TO VERIFY`)؛ قيود cache. **R1.** **Trigger:** `TRG-USAGE`.

### 4.9 Common Crawl كمخزن مواضيع/كيانات عربي

- **يخدم:** A3 (تجميع مواضيع)، 6.3.
- **المصدر:** https://commoncrawl.org/get-started · الشروط `TO VERIFY`: https://commoncrawl.org/terms-of-use
- **القيود:** ضخم؛ compute ثقيل؛ ليس محدّثًا لحظيًا (دورة الزحف `TO VERIFY`)؛ تغطية العربية والخليج `TO VERIFY`.
- **R1.** **P3** (بحث/مواضيع داخلي، لا ميزة للعميل في MVP). **Trigger:** لا يوجد.

### 4.10 Estimated Demand Index — مقياس داخلي (F0)

- **التعريف:** مؤشر تقديري من إشارات متاحة: impressions العميل (GSC)، اهتمام نسبي (Trends إن توفر)، pageviews (4.6)، حضور الكلمة في عناوين النتائج المتاحة (إن توفر SERP)، وKeyword Planner (4.2) إن توفر. **الأوزان في config؛ الصيغة تظهر للمستخدم.**
- **القاعدة:** يُسمّى **«مؤشر طلب تقديري»** ولا يُقدَّم كـ«حجم بحث»، ولا يقارَن بأرقام Semrush/Ahrefs.
- **البديل المدفوع:** keyword metrics provider. **Trigger:** `TRG-QUALITY` ∧ (`TRG-CLIENTS` ∨ `TRG-MRR`).

---

## 5) SERP والترتيب → يخدم A4، A5، A7، A8، C3، C4، C5، B1 (AI Overviews)

> **الحقيقة الصريحة:** لا يوجد مصدر **شرعي ومجاني** لترتيب كلمات عشوائية يوميًا حسب المدينة والجهاز، ولا لـfeatured snippets/PAA/AI Overviews على نطاق واسع.
> **الاستراتيجية الصفرية:** (١) **GSC Rank Mode** للعميل المتحقق (حقيقي لكن متوسطات)، (٢) إدخال يدوي/CSV لمن يريد، (٣) **تأجيل** التتبع الدقيق لحين دخل يغطي SERP provider، (٤) **لا scraping مباشر أبدًا.**

### 5.1 GSC Rank Mode (بديل Search Console)

- **يخدم:** A4 (نسخة «ترتيب الظهور الفعلي»)، C3 (بعد searchAppearance)، D3 (تنبيهات تغيّر).
- **القيمة للعميل:** ترتيب متوسط حقيقي لكل استعلام/صفحة/دولة/جهاز + impressions/clicks + توزيع المراكز + كلمات رابحة/خاسرة + تغيّر بين فترتين.
- **الحد المجاني:** F1 (3.1).
- **القيود (يجب إعلانها في الـUI):**
  - **متوسط** وليس قياسًا لحظيًا لموضع ثابت.
  - يغطي الاستعلامات التي أظهرت impressions فقط؛ لا «كلمة مستهدفة لم تظهر بعد».
  - **لا مدينة ولا جوال/مكتبي بدقة SERP**؛ الجهاز/الدولة فقط (`TO VERIFY`).
  - لا بيانات للمنافسين، ولا Share of Voice حقيقي — فقط **Visibility Share داخلي** على استعلامات العميل.
  - تأخر البيانات (`TO VERIFY`).
- **المخاطر:** R0؛ خطر سوء الفهم (العميل يقارنه بترتيب يدوي).
- **البديل المدفوع:** SERP provider (5.2).
- **Trigger:** `TRG-CLIENTS` أو `TRG-MRR` (أول بند مدفوع في الخطة — انظر ج-3).

### 5.2 مزوّدو SERP APIs (حدود مجانية/تجريبية)

- **يخدم:** A4 (يومي، مدينة، جهاز)، A5 (Top 10)، A7 (keyword gap)، C3/C4 (features وملكية snippet)، C5 (PAA)، B1 (AI Overviews — Wave 2).
- **المرشحون للتقييم (كلها `TO VERIFY` — الحد المجاني، الاستخدام التجاري، إعادة البيع/white-label، تخزين النتائج، دعم الدول/المدن/الأجهزة، ميزات الـSERP، عمق النتائج، SLA، ومستند الشروط):**
  - SerpApi — https://serpapi.com/pricing
  - Serper — https://serper.dev
  - SearchApi — https://www.searchapi.io/pricing
  - DataForSEO — https://dataforseo.com/pricing
  - غيرهم يُضاف بعد التقييم (`sv_data_providers`).
- **قاعدة الاستخدام:** أي طبقة مجانية/تجريبية = **F3 (تطوير واختبار فقط)** ولا تُبنى عليها وعود للعملاء. الإنتاج يُشغَّل بـ**pay-per-call مع سقف ميزانية صارم** (circuit breaker في المرجع B7/D5).
- **المخاطر (صريحة):**
  - هؤلاء الموردون **يجمعون نتائج Google بوسائل آلية**؛ المخاطرة القانونية **لا تختفي بتفويض الطرف**.
  - ✔ Google رفعت دعوى ضد SerpApi (ديسمبر 2025)؛ وتقارير عن رفض محكمة لادعاءات DMCA (يوليو 2026) ثم شكوى معدّلة (أغسطس 2026) — **الوضع غير محسوم** (روابط 0.5).
  - احتمال انقطاع المزوّد أو تغيّر شروطه أو تسعيره → **provider abstraction إلزامي + مزوّد احتياطي.**
  - مراجعة قانونية قبل الإنتاج: هل شروط Google (`TO VERIFY` https://policies.google.com/terms) تؤثر على عملائنا/علينا كمستهلك لهذه البيانات؟
- **البديل المدفوع:** هو نفسه (الاختيار بين المزوّدين).
- **Trigger:** `TRG-CLIENTS ∨ TRG-MRR` ثم `TRG-USAGE` لرفع الباقة.

### 5.3 Google Custom Search JSON API — **مستبعد**

- ✔ مغلق أمام الجدد وإيقاف 2027-01-01 (https://developers.google.com/custom-search/v1/overview). ولا يمثل ترتيب google.com أصلًا. لا يدخل أي مرحلة.

### 5.4 Bing Search APIs — **مستبعد**

- ✔ أُوقفت 2025-08-11. بيانات Bing لموقع العميل فقط عبر Webmaster Tools (3.4).

### 5.5 محركات بفهرس مستقل (Brave Search API / Mojeek API)

- **يخدم:** B3 (بحث استرجاع كوكيل للـcitations)، A7 (اكتشاف منافسين بالتقاطع)، C5 (أسئلة).
- **المصادر:** https://brave.com/search/api/ · https://www.mojeek.com/services/api/ — **الحد المجاني والتسعير والاستخدام التجاري والتخزين `TO VERIFY`.**
- **القيود (حاسمة):** **نتائجها ≠ نتائج Google**، فلا تُستخدم لتتبع ترتيب Google؛ تُوسَم دائمًا «فهرس مستقل — ليس Google».
- **R1.** **البديل المدفوع:** نفس المزوّد بباقة أعلى. **Trigger:** `TRG-USAGE`.

### 5.6 Manual/CSV Rank Import

- **يخدم:** A4 لمن يستخدم أدوات أخرى؛ A5.
- **الحد المجاني:** F0 (استيراد ملفات). يحفظ المصدر «يدوي» ويمنع خلطه مع قياسات المزوّد (`sv_rank_checks.source`).
- **R0.**

### 5.7 «التقاط المستخدم» (Browser extension لتسجيل ما يراه العميل) — **مؤجل P3**

- **الفكرة:** إضافة متصفح تسجّل نتائج بحث العميل نفسه. **مخاطر خصوصية وشروط متاجر الإضافات وشروط Google (`TO VERIFY`)** ولا تمثل قياسًا قابلًا للمقارنة. **R2 — خارج MVP.**

### 5.8 AI Overviews / Featured Snippet / PAA / Local Pack

- **لا مصدر مجاني شرعي.** الحد الأقصى المجاني: **GSC searchAppearance** لبيان أنواع الظهور التي يحصل عليها موقع العميل (توفر الأبعاد `TO VERIFY`). كل ما عدا ذلك → SERP provider (5.2) → **مؤجل لحين الدفع** (انظر أ).

---

## 6) الـBacklinks → يخدم A6، A7، B3

> **الحقيقة الصريحة:** لا يوجد فهرس روابط **مجاني** بحجم Ahrefs/Majestic. ما نقدّمه مجانًا: **(١)** روابط موقع العميل نفسه من أدواته (GSC/Bing) **(٢)** مؤشرات **domain-level** تقريبية من بيانات مفتوحة **(٣)** تحليل anchors والتغيّر عبر snapshots لما يتوفر.
> الـ**gap التنافسي على مستوى URL** → مؤجل.

### 6.1 Search Console — تقرير Links

- **يخدم:** A6 (الملف الحالي، أهم الصفحات المرتبطة، anchors).
- **الحد المجاني:** F1. **التوفر عبر API غير مؤكد `TO VERIFY`**؛ المتوقع **تصدير يدوي** من واجهة GSC → **رفع CSV** يحلله رصد (parser داخلي).
- **القيود:** عينة وليست كل الروابط؛ لا عمق تاريخي؛ يحتاج خطوة يدوية من العميل.
- **R0.** **Trigger:** `TRG-QUALITY` → مزوّد backlinks.

### 6.2 Bing Webmaster — Inbound Links

- **يخدم:** A6.
- **الحد المجاني:** F1 — الدوال المتاحة وحدودها `TO VERIFY` (https://learn.microsoft.com/en-us/bingwebmaster/). مصدر ثانٍ يكمّل GSC. **R0.**

### 6.3 Common Crawl Web Graph

- **يخدم:** A6 (domain-level: عدد/قائمة referring domains تقريبية)، A7، 6.4.
- **المصدر:** https://commoncrawl.org/web-graphs ؛ الشروط `TO VERIFY`.
- **القيمة:** إشارة سلطة/ارتباط على مستوى الدومين/الـhost.
- **القيود:** **domain/host-level فقط**؛ دورة تحديث بطيئة (`TO VERIFY`)؛ تغطية تتأثر بسياسات الزحف (CCBot)؛ معالجة ثقيلة (compute/تخزين)؛ أغلب الروابط الصغيرة غير ممثلة.
- **المخاطر:** R1؛ تضليل العميل بأرقام «غير كاملة» → **نعرضها كمؤشرات تقريبية بوسوم المصدر والتاريخ** (قاعدة المرجع A6).
- **البديل المدفوع:** BacklinkProvider (ب-2). **Trigger:** `TRG-QUALITY ∧ (TRG-CLIENTS ∨ TRG-MRR)`.

### 6.4 Open PageRank

- **يخدم:** A6/A7 (مقياس سلطة دومين 0–10).
- **المصدر:** https://www.domcop.com/openpagerank/ ؛ API key؛ **الحد المجاني، الاستخدام التجاري، الـattribution `TO VERIFY`.**
- **القيود:** دومين فقط؛ دقة وتحديث `TO VERIFY`. **R1.** **Trigger:** `TRG-USAGE`.

### 6.5 قوائم ترتيب الدومينات المفتوحة (Tranco / Majestic Million)

- **يخدم:** A7 (ترتيب شعبية تقريبي).
- **المصادر:** https://tranco-list.eu · https://majestic.com/reports/majestic-million — التراخيص وشروط الاستخدام التجاري `TO VERIFY`.
- **القيود:** دومينات الأعلى فقط (المواقع الصغيرة غائبة). **R1.**

### 6.6 Cloudflare Radar (ترتيب دومينات/اتجاهات)

- **يخدم:** A7 (مؤشر اتجاه)، D4.
- **المصدر:** https://developers.cloudflare.com/radar/ — **ترخيص البيانات (قد يكون non-commercial) `TO VERIFY`** ← **R1/R2 حتى يُحسم.**

### 6.7 Ahrefs Webmaster Tools (للعميل — توصية لا تكامل)

- أداة مجانية (للمواقع المتحقق منها) من Ahrefs؛ **لا نعتمد على تكامل** ولا نجمع منها آليًا. نوصي العميل باستخدامها ويرفع CSV إن رغب. الشروط والحدود `TO VERIFY`: https://ahrefs.com/webmaster-tools · **R1 (CSV يدوي فقط).**

### 6.8 زاحفنا لتحليل الروابط الداخلية/الصادرة

- **يخدم:** A1، A6 (الروابط الصادرة للعميل والمنافس المدخَل يدويًا).
- **F0.** لا يكشف الروابط **الواردة** من مواقع أخرى. R0/R1.

### 6.9 Disavow candidates

- تُستخرج داخليًا من إشارات مجانية (anchors، توزيع domain authority التقريبي)؛ **تسمّى «مرشحة للمراجعة»** ولا يُصدَّر disavow تلقائيًا (قاعدة المرجع A6). **R0.**

---

## 7) Structured Data → يخدم C2، C6، B5

> **الحكم:** مغطاة مجانيًا بالكامل (F0)، مع نافذة تحقق مقارن عبر GSC URL Inspection.

### 7.1 Schema.org vocabulary

- **المصدر:** https://schema.org/docs/developers.html (ملفات JSON-LD/RDF/CSV) ؛ الترخيص `TO VERIFY`: https://schema.org/docs/terms.html
- **يخدم:** C2 (التحقق من الأنواع والخصائص ضد النسخة المعتمدة؛ `sv_schema_rules.vocab_version`).
- **R1** (ترخيص CC BY-SA المتوقع، `TO VERIFY`).

### 7.2 Schema Markup Validator (validator.schema.org)

- **الواقع:** واجهة ويب؛ **لا API عام موثّق** `TO VERIFY` → **لا نؤتمته**. نضع «افتح في Validator» كرابط يدوي للمستخدم فقط. https://validator.schema.org/
- **R0** (رابط فقط).

### 7.3 Rich Results Test / GSC URL Inspection API

- Rich Results Test واجهة بلا API عام `TO VERIFY`: https://search.google.com/test/rich-results
- **البديل الرسمي:** URL Inspection API (حالة rich results للصفحة المفهرسة في موقع العميل المتحقق) — الحصة اليومية `TO VERIFY`: https://developers.google.com/webmaster-tools/v1/urlInspection.index/inspect
- **يخدم:** C2 (تحقق مقارن حقيقي من Google). **F1، R0.** **Trigger:** لا يوجد.

### 7.4 قواعد Google الخاصة بكل نوع

- **المصدر:** https://developers.google.com/search/docs/appearance/structured-data/search-gallery
- **كيفية الاستخدام:** تُشفَّر في `sv_schema_rules` **كبيانات بنسخة وتاريخ آخر تحقق** (لا في الكود). أهلية الأنواع الحالية `TO VERIFY` وقت التنفيذ ودوريًا (قاعدة المرجع C2).

### 7.5 مكتبات التحليل والتحقق (F0)

- **المصادر:** extruct https://github.com/scrapinghub/extruct · jsonld.js https://github.com/digitalbazaar/jsonld.js · PyLD https://github.com/digitalbazaar/pyld · pySHACL https://github.com/RDFLib/pySHACL · rdflib https://github.com/RDFLib/rdflib · Nu Html Checker https://github.com/validator/validator (التراخيص `TO VERIFY`).
- **ملاحظة:** لا توجد قواعد SHACL رسمية كاملة لـschema.org؛ **نبني rules حسب نوع** (`TO VERIFY` توفر مجتمعي).
- **R1.**

---

## 8) GEO → يخدم B1–B7، A3، C5، C6

> **الحقيقة الصريحة:** **لا يوجد طريق مجاني ومستقر لقياس ChatGPT وClaude وPerplexity وCopilot وAI Overviews على نطاق** (لا طبقات مجانية دائمة معروفة — `TO VERIFY` لكل مزوّد). الاستراتيجية الصفرية:
> **(١)** قياس **حقيقي مجاني**: AI referral traffic من GA4 (8.7) + زيارات AI crawlers من السجلات (3.6) + فحص الجاهزية (8.5/8.6).
> **(٢)** **Gemini API** كمحرك قياس وحيد في الطبقة المجانية، **مع قيود جوهرية** (8.1).
> **(٣)** **BYOK**: العميل يستخدم مفاتيحه لمحركات يملك حسابًا بها.
> **(٤)** **Assisted Capture**: المستخدم يلصق إجابات ويحلّلها رصد.
> **(٥)** نماذج open-source **للتحليل** (sentiment/mention/intent/توصيات)، **لا لقياس المحركات**.
> **(٦)** المحركات الأخرى → مؤجلة للدفع.

### 8.1 Gemini API (الطبقة المجانية)

- **يخدم:** B1 (محرك Gemini)، B2، B4، B6، C6.
- **الحد المجاني:** F2 — ✔ يوجد طبقة مجانية في صفحة التسعير، والحدود تختلف حسب النموذج `TO VERIFY`: https://ai.google.dev/gemini-api/docs/pricing · https://ai.google.dev/gemini-api/docs/rate-limits · https://ai.google.dev/gemini-api/docs/billing · الشروط https://ai.google.dev/gemini-api/terms
- **ملاحظات موثقة وقت المراجعة (تُعاد المراجعة):**
  - ✔ **الطبقة المجانية: «المحتوى يُستخدم لتحسين منتجات Google»** — خصوصية: لا نرسل بيانات سرية للعميل عبرها؛ prompts العامة (أسئلة جمهور + أسماء براندات) مقبولة بعد قرار قانوني/خصوصية.
  - ✔ **Grounding with Google Search «غير متاح» في الطبقة المجانية** للنماذج المعروضة → القياس بدون grounding يعكس **معرفة النموذج** لا نتائج البحث الحية؛ **يُوسَم** «Gemini API — بدون بحث حي».
  - الـAPI **≠** تطبيق Gemini **≠** AI Overviews؛ لا نساوي بينها (قاعدة المرجع B1: وسم الطريقة).
- **القيود:** حدود طلبات/توكنات، **قد تتغير**؛ استخدام تجاري في الطبقة المجانية `TO VERIFY`.
- **المخاطر:** R1 (خصوصية + تغيّر الحصص).
- **البديل المدفوع:** Gemini Paid (ينهي استخدام المحتوى للتحسين ويرفع الحدود ويفتح grounding — `TO VERIFY`) ← **أول ترقية GEO منطقية.**
- **Trigger:** `TRG-USAGE ∨ TRG-RISK(خصوصية)` ∧ (`TRG-CLIENTS ∨ TRG-MRR`).

### 8.2 طبقات مجانية أخرى لنماذج LLM (كلها `TO VERIFY`)

| المزوّد                           | الرابط                                                         | الاستخدام المقترح                           | الحالة المبدئية          |
| -------------------------------- | -------------------------------------------------------------- | ------------------------------------------- | ------------------------ |
| Groq                             | https://console.groq.com/docs/rate-limits                      | تصنيف/تحليل                                 | F3 — تطوير               |
| OpenRouter (نماذج free)          | https://openrouter.ai/docs/api-reference/limits                | تجارب                                       | F3                       |
| Cloudflare Workers AI            | https://developers.cloudflare.com/workers-ai/platform/pricing/ | تحليل خفيف                                  | F2 — `TO VERIFY` الإنتاج |
| Mistral (La Plateforme)          | https://docs.mistral.ai/deployment/laplateforme/tier/          | تحليل                                       | F2/F3                    |
| Cohere (Trial)                   | https://docs.cohere.com/docs/rate-limits                       | **تجريبي/غير تجاري على الأرجح `TO VERIFY`** | F3                       |
| Hugging Face Inference Providers | https://huggingface.co/docs/inference-providers/pricing        | نماذج مفتوحة                                | F2/F3                    |
| GitHub Models                    | https://docs.github.com/en/github-models                       | prototyping فقط على الأرجح `TO VERIFY`      | F3                       |

- **قاعدة:** ما لم تسمح شروطه صراحةً بالإنتاج والاستخدام التجاري → **F3 — لا يدخل منتجًا للعملاء.** وبوّابة `LlmProvider` تحدّد الحصص وتبدّل بينها (ب).
- **المخاطر:** أمان/خصوصية مختلفة لكل مزوّد؛ تغيّر الشروط؛ تقييد معدّل شديد. **R1/R2.**

### 8.3 OpenAI / Anthropic / Perplexity / Microsoft Copilot (APIs الرسمية)

- **يخدم:** B1.
- **الحد المجاني:** **لا طبقة مجانية دائمة معروفة — `TO VERIFY` لكل مزوّد** (الأسعار/الحدود/الشروط):
  - OpenAI https://platform.openai.com/docs/pricing
  - Anthropic https://www.anthropic.com/pricing
  - Perplexity https://docs.perplexity.ai
  - Copilot: لا API عام معادل معروف (`TO VERIFY`).
- **المسار الصفري:** **BYOK** (العميل يضع مفتاحه، وتُحسب تكلفته على حسابه — 16.1) و**Assisted Capture** (8.9). غير ذلك → **مؤجل للدفع.**
- **R0** (استخدام رسمي)، لكن «API ≠ ما يراه مستخدم الواجهة» (وسم الطريقة إلزامي). **Trigger:** `TRG-CLIENTS ∨ TRG-MRR`.

### 8.4 نماذج Open-source (Self-hosted — F4)

- **يخدم:** B4 (sentiment)، B2/B1 (استخراج mention/ترتيب الذكر من الإجابات)، B6، C5 (تنويعات)، C6، A3 (intent)، B3 (تصنيف نوع المصدر).
- **أدوات التشغيل:** Ollama https://ollama.com · llama.cpp https://github.com/ggml-org/llama.cpp · vLLM https://github.com/vllm-project/vllm (التراخيص `TO VERIFY`).
- **النماذج المرشحة للاختبار على العربية (التراخيص وشروط الاستخدام التجاري `TO VERIFY` لكل نموذج):** Qwen https://huggingface.co/Qwen · Llama · Mistral · Gemma https://ai.google.dev/gemma/terms · Jais (Inception/MBZUAI) https://huggingface.co/inceptionai · ALLaM · Fanar (QCRI) https://fanar.qa — **توفر الأوزان والترخيص لكل من ALLaM وFanar `TO VERIFY`**.
- **Embeddings/تجميع:** multilingual-e5 https://huggingface.co/intfloat/multilingual-e5-large · BGE-M3 https://huggingface.co/BAAI/bge-m3 · LaBSE (التراخيص `TO VERIFY`).
- **القيود الحاسمة:**
  - **ليست «مجانية»**: CPU/GPU وصيانة؛ GPU مؤجر مدفوع (`TO VERIFY` أي «free GPU» موثوق).
  - **لا تقيس محركات الـAI الحقيقية**؛ إن استُخدمت كـ«محرك وكيل» تُوسَم **«نموذج وكيل — ليس محرّكًا حقيقيًا»**.
  - جودة العربية/اللهجات تُقاس داخليًا (benchmark صغير) قبل الاعتماد؛ ضبط hallucination.
- **المخاطر:** R1 (ترخيص النموذج). **البديل المدفوع:** LLM API مدفوع (Gemini Paid وغيره). **Trigger:** `TRG-QUALITY ∨ TRG-USAGE(CPU)`.

### 8.5 فحص AI Crawlers

- **يخدم:** B5.
- **المصدر:** فحص داخلي لـ`robots.txt` + اختبار طلب بـUser-Agent (F0). **أسماء وسلوك الـcrawlers الرسمية تُؤخذ من توثيق كل مزوّد (`TO VERIFY`):** OpenAI https://platform.openai.com/docs/bots · Google https://developers.google.com/search/docs/crawling-indexing/overview-google-crawlers · Perplexity https://docs.perplexity.ai/guides/bots · Common Crawl CCBot https://commoncrawl.org/ccbot · Anthropic (صفحة المساعدة عن الزاحف — الرابط `TO VERIFY` من support.anthropic.com).
- **R0.** **Trigger:** لا يوجد.

### 8.6 llms.txt

- فحص وجود/صياغة ملف `/llms.txt` — المواصفة المقترحة https://llmstxt.org ؛ **فائدته الفعلية واعتماد المحركات له `TO VERIFY`** (فحص اختياري مقترح). F0، R0.

### 8.7 AI Referral Traffic (GA4) — **قياس GEO حقيقي ومجاني**

- **يخدم:** B1 (بديل/مكمّل للقياس)، D2.
- **الفكرة:** استخراج sessions القادمة من مصادر معروفة (chatgpt.com، perplexity.ai، gemini.google.com، copilot.microsoft.com، claude.ai…) من GA4 عبر `sessionSource`/`sessionSourceMedium`. **قائمة النطاقات في config.**
- **الحد المجاني:** F1 (3.3).
- **القيود:** بعض التطبيقات **لا ترسل referrer** → ذكر غير مرئي؛ نقرات AI Overviews تُحتسب غالبًا ضمن google organic (`TO VERIFY`)؛ يقيس **الزيارات** لا **الذكر**. يُسمى «AI Referral Visibility» ولا يُخلط مع Mention rate.
- **R0.**

### 8.8 زيارات AI crawlers من السجلات

- من 3.6؛ يقيس الوصول للمحتوى لا الاستشهاد. **F1، R1** (خصوصية IPs).

### 8.9 Assisted Capture (لصق/رفع إجابات)

- **الفكرة:** المستخدم يشغّل الـprompt بنفسه في أي محرك ويلصق/يرفع الإجابة (أو screenshot لاحقًا) فيحلّلها رصد (mentions/citations/sentiment) ويخزّنها كعيّنة بوسم «يدوي».
- **القيمة:** تغطية **كل المحركات** بصفر تكلفة API.
- **القيود:** جهد المستخدم؛ لا جدولة؛ عدم تمثيلية العيّنة (يُعلن).
- **R0** (المستخدم هو من يقرأ الإجابة بحسابه). يُخزَّن `capture_method='assisted'` في `sv_prompt_runs`.

### 8.10 Wikidata / Wikipedia كإشارة كيان

- **يخدم:** B5 (entities).
- فحص وجود الكيان وروابط `sameAs` (4.5). F0/F2، R1.

### 8.11 Google Knowledge Graph Search API

- **يخدم:** B5/C3 (حالة الكيان).
- **المصدر:** https://developers.google.com/knowledge-graph — **الحصة والتوفر والشروط `TO VERIFY`.** R1.

### 8.12 حضور الموقع في Common Crawl (Index)

- **يخدم:** B5 (مؤشر وجود المحتوى في corpus مفتوح شائع).
- **المصدر:** https://index.commoncrawl.org (الاستخدام العادل `TO VERIFY`). إشارة تقريبية، لا تعني ظهورًا في أي محرك AI. **F0/F2، R1.**

---

## 9) اللغة العربية (NLP) → يخدم A3، A5، B2، B4، C1، C5

> **الحكم:** مغطاة مجانيًا (F0) **بشرط فحص تراخيص نماذج/بيانات كل مكتبة**، وبناء طبقة تطبيع داخلية.

| الأداة                            | الوظيفة                                      | الرابط                                                                                                      | ترخيص/شروط                                                        |
| --------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| **CAMeL Tools**                   | تطبيع، تحليل صرفي، lemmatization، dialect ID | https://github.com/CAMeL-Lab/camel_tools                                                                    | كود + **نماذج/بيانات منفصلة الترخيص** `TO VERIFY`                 |
| **Farasa**                        | تقطيع/stemming                               | https://farasa.qcri.org                                                                                     | **قد تقيّد الاستخدام التجاري `TO VERIFY`** — لا يدخل MVP قبل الحسم |
| **PyArabic**                      | تطبيع/تشكيل/أرقام                            | https://github.com/linuxscout/pyarabic                                                                      | `TO VERIFY` (قد يكون GPL)                                         |
| **Qalsadi / Tashaphyne**          | lemmatizer / light stemmer                   | https://github.com/linuxscout/qalsadi · https://github.com/linuxscout/tashaphyne                            | `TO VERIFY` (قد يكون GPL)                                         |
| **NLTK ISRI stemmer**             | stemmer خفيف                                 | https://www.nltk.org/_modules/nltk/stem/isri.html                                                           | `TO VERIFY`                                                       |
| **Stanza (Arabic)**               | tokenization/POS                             | https://stanfordnlp.github.io/stanza/                                                                       | `TO VERIFY`                                                       |
| **AraBERT / CAMeLBERT / MARBERT** | embeddings/تصنيف                             | https://github.com/aub-mind/arabert · https://huggingface.co/CAMeL-Lab · https://github.com/UBC-NLP/marbert | `TO VERIFY` لكل نموذج                                             |
| **fastText LID / lingua-py**      | اكتشاف اللغة                                 | https://fasttext.cc/docs/en/language-identification.html · https://github.com/pemistahl/lingua-py           | `TO VERIFY`                                                       |
| **NADI / MADAR**                  | بيانات لهجات للتقييم                         | https://nadi.dlnlp.ai/ · https://camel.abudhabi.nyu.edu/madar/                                              | **غالبًا بحثية فقط `TO VERIFY`**                                   |
| **ICU / Unicode CLDR**            | تطبيع الأرقام والـbidi                       | https://icu.unicode.org                                                                                     | `TO VERIFY`                                                       |

- **يخدم A3:** تطبيع (أ/إ/آ/ا، ة/ه، ى/ي، التشكيل، التطويل، الأرقام العربية/الهندية/اللاتينية) **داخليًا بقواعد** — لا يحتاج مكتبة خارجية؛ ويُتاح stemming/lemmatization من مكتبة مرخّصة مناسبة.
- **اللهجات:** وسم اللهجة (خليجي/مصري/شامي/مغاربي) بمصنّف CAMeL أو نموذج مدرَّب على بيانات **بترخيص يسمح بالتجاري** (`TO VERIFY`)؛ وإلا نبني قاموس تحويلات داخلي لأكثر التنويعات شيوعًا.
- **Arabizi/Franco-Arab:** لا أداة ناضجة مفتوحة معروفة (`TO VERIFY`) → قواعد داخلية + LLM (P3 كما في المرجع).
- **القيود:** ازدواج التراخيص (كود مفتوح/نموذج مقيّد)؛ دقة اللهجات محدودة؛ تكلفة تشغيل النماذج الثقيلة.
- **المخاطر:** R1 (تراخيص copyleft/non-commercial).
- **البديل المدفوع:** Cloud NLP APIs (`TO VERIFY`) أو LLM API. **Trigger:** `TRG-QUALITY` (دقة اللهجات) ∧ (`TRG-CLIENTS ∨ TRG-MRR`).

---

## 10) البنية التحتية → يخدم كل البنود (S0)

> **تنبيه جوهري:** اختيار البنية يجب أن يتسق مع **P0** (الـstack الفعلي: `TO VERIFY`). الجداول التالية **خيارات بحد مجاني**، وليست قرارًا. كل «free tier» عرضة لـ: (١) تقييد الاستخدام التجاري، (٢) إيقاف المشاريع الخاملة، (٣) غياب SLA، (٤) تغيّر الحدود دون إشعار. **كل حد = `TO VERIFY`** من رابط التسعير الرسمي.

### 10.1 الاستضافة والـcompute

| الخدمة                      | الدور                    | رابط التسعير/الشروط                                                                                                                        | ملاحظات وقيود                                                                                         | Trigger             |
| --------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------- |
| Cloudflare (Pages/Workers)  | واجهة + API خفيف + cron  | https://www.cloudflare.com/plans/ · https://developers.cloudflare.com/workers/platform/pricing/                                            | حدود CPU/وقت التنفيذ تمنع الزحف الثقيل `TO VERIFY`                                                    | `TRG-USAGE`         |
| Vercel (Hobby)              | واجهة                    | https://vercel.com/pricing                                                                                                                 | **الخطة المجانية مخصصة غالبًا للاستخدام الشخصي/غير التجاري `TO VERIFY`** → **R1: لا تصلح لمنتج تجاري** | قبل الإطلاق التجاري |
| Netlify                     | واجهة                    | https://www.netlify.com/pricing/                                                                                                           | حدود bandwidth/build `TO VERIFY`                                                                      | `TRG-USAGE`         |
| Fly.io / Render             | سيرفرات صغيرة (workers)  | https://fly.io/docs/about/pricing/ · https://render.com/pricing                                                                            | وجود/غياب طبقة مجانية دائمة `TO VERIFY`؛ sleep للخدمات الخاملة                                        | `TRG-USAGE`         |
| Oracle Cloud «Always Free»  | VM للزحف/النماذج الصغيرة | https://www.oracle.com/cloud/free/                                                                                                         | حدود الموارد وإمكانية استعادة الحساب/مصادرة الموارد الخاملة `TO VERIFY`                               | `TRG-RISK`          |
| GCP / AWS / Azure Free Tier | مكمّلات                   | https://cloud.google.com/free · https://aws.amazon.com/free/ · https://azure.microsoft.com/free/                                           | معظمها **credits مؤقتة** أو «always free» محدود `TO VERIFY` → F3                                      | `TRG-USAGE`         |
| GitHub Actions (cron/jobs)  | مهام مجدولة غير حرجة     | https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions | دقائق محدودة للمستودعات الخاصة؛ **لا SLA للـcron** `TO VERIFY` → لا للمهام الحرجة                     | `TRG-USAGE`         |

### 10.2 قواعد البيانات والتحليلات

| الخدمة                              | الدور                                            | الرابط                                                                              | قيود                                                     | Trigger     |
| ----------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------- | -------------------------------------------------------- | ----------- |
| Supabase (Postgres)                 | DB رئيسية (إن توافق مع P0)                       | https://supabase.com/pricing                                                        | **إيقاف المشاريع الخاملة**، حدود حجم/اتصالات `TO VERIFY` | `TRG-USAGE` |
| Neon (Postgres)                     | DB رئيسية بديلة                                  | https://neon.com/pricing                                                            | حدود compute/تخزين `TO VERIFY`                           | `TRG-USAGE` |
| Cloudflare D1 / Turso               | SQLite موزّع                                      | https://developers.cloudflare.com/d1/platform/pricing/ · https://turso.tech/pricing | غير مناسب لتقسيم زمني ضخم (`sv_rank_checks`)             | `TRG-USAGE` |
| **DuckDB + Parquet على R2/B2** (F0) | تخزين تاريخي ضخم بتكلفة أدنى (SERP/AI snapshots) | https://duckdb.org · https://parquet.apache.org                                     | إضافة طبقة archival خارج DB الرئيسية؛ تعقيد هندسي        | `TRG-USAGE` |
| ClickHouse (OSS)                    | تحليلات ضخمة (لاحقًا)                             | https://clickhouse.com                                                              | تشغيله علينا (F4)                                        | `TRG-USAGE` |

### 10.3 الطوابير والمهام (Jobs)

| الخدمة                                                      | الرابط                                                                 | قيود                              | Trigger     |
| ----------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------- | ----------- |
| Cloudflare Queues / Cron Triggers                           | https://developers.cloudflare.com/queues/platform/pricing/             | حدود `TO VERIFY`                  | `TRG-USAGE` |
| Upstash (Redis/QStash)                                      | https://upstash.com/pricing                                            | حدود أوامر/رسائل `TO VERIFY`      | `TRG-USAGE` |
| Inngest / Trigger.dev                                       | https://www.inngest.com/pricing · https://trigger.dev/pricing          | حدود تنفيذ/عمل متزامن `TO VERIFY` | `TRG-USAGE` |
| **Postgres-based queue** (مثل pg-boss/graphile-worker — F0) | https://github.com/timgit/pg-boss · https://github.com/graphile/worker | لا خدمة إضافية؛ تحمّل على DB       | `TRG-USAGE` |

> هل في P0 job queue؟ `TO VERIFY` (يتكرر من المرجع). إن وُجد، **لا نضيف خدمة جديدة**.

### 10.4 التخزين

| الخدمة           | الدور                         | الرابط                                          | قيود                                                                         |
| ---------------- | ----------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------- |
| Cloudflare R2    | HTML snapshots، PDFs، Parquet | https://developers.cloudflare.com/r2/pricing/   | حدود التخزين/العمليات `TO VERIFY` (ميزة: بلا egress حسب التوثيق `TO VERIFY`) |
| Backblaze B2     | بديل                          | https://www.backblaze.com/cloud-storage/pricing | `TO VERIFY`                                                                  |
| Supabase Storage | ملفات صغيرة                   | https://supabase.com/pricing                    | `TO VERIFY`                                                                  |

### 10.5 البريد (للتنبيهات والتقارير)

| الخدمة     | الرابط                              | قيود                                                |
| ---------- | ----------------------------------- | --------------------------------------------------- |
| Resend     | https://resend.com/pricing          | حدود يومية/شهرية ودومين واحد على الأرجح `TO VERIFY` |
| Brevo      | https://www.brevo.com/pricing/      | حدود إرسال يومية `TO VERIFY`                        |
| Amazon SES | https://aws.amazon.com/ses/pricing/ | التسعير/الطبقة المجانية `TO VERIFY`                 |
| MailerSend | https://www.mailersend.com/pricing  | `TO VERIFY`                                         |

- **قاعدة:** دومين مرسل مخصص + SPF/DKIM/DMARC من اليوم الأول؛ white-label (A9) قد يتطلب دومين العميل (`TO VERIFY` حسب المزوّد). **خدمة P0 للبريد إن وُجدت لها الأولوية.**

### 10.6 المراقبة والأخطاء والتحليلات

| الخدمة                     | الرابط                                                             | قيود                                                 |
| -------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------- |
| Sentry                     | https://sentry.io/pricing/                                         | حدود أحداث/مقاعد `TO VERIFY`                         |
| Grafana Cloud              | https://grafana.com/pricing/                                       | حدود metrics/logs `TO VERIFY`                        |
| UptimeRobot / Better Stack | https://uptimerobot.com/pricing/ · https://betterstack.com/pricing | **الاستخدام التجاري في الطبقة المجانية `TO VERIFY`** |
| PostHog                    | https://posthog.com/pricing                                        | حدود أحداث `TO VERIFY`                               |
| OpenTelemetry (F0)         | https://opentelemetry.io                                           | تجميع ذاتي                                           |

### 10.7 مكمّلات

| الخدمة               | الدور                                                        | الرابط                                       |
| -------------------- | ------------------------------------------------------------ | -------------------------------------------- |
| Cloudflare DNS/CDN   | DNS + cache                                                  | https://www.cloudflare.com/plans/            |
| Cloudflare Turnstile | CAPTCHA لنماذج التسجيل (يمنع إساءة استخدام التجربة المجانية) | https://developers.cloudflare.com/turnstile/ |

- **المخاطر العامة للفئة 10:** تعدد الخدمات المجانية = تعقيد تشغيل؛ **نبدأ بأقل عدد ممكن** (DB + storage + queue + email + monitoring) ونستفيد مما في P0 أولًا. **البديل المدفوع:** نفس الخدمات بباقات أعلى (لا refactor إن حافظنا على adapters — ب-2 (I12)).

---

## 11) التقارير: PDF والـCharts → يخدم A9، D2

> **الحكم:** مغطاة بالكامل بمكتبات مفتوحة (F0)، **والتحدي الأهم هو العربية (RTL + shaping + الخطوط)**.

### 11.1 توليد PDF

| الأداة                                   | الرابط                                                     | العربية/RTL                                                           | ملاحظات                                               |
| ---------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------- |
| **Chromium عبر Playwright** (`page.pdf`) | https://playwright.dev/docs/api/class-page#page-pdf        | يعتمد على محرك المتصفح (تشبيك وbidi ممتازان عادةً `TO VERIFY` باختبار) | **مرشّح أول**: نفس HTML/CSS للـdashboard؛ compute أثقل |
| **WeasyPrint**                           | https://weasyprint.org                                     | يعتمد على Pango/HarfBuzz — اختبار إلزامي `TO VERIFY`                  | HTML/CSS → PDF، أخف من Chromium                       |
| **Typst**                                | https://typst.app                                          | دعم RTL يُختبر `TO VERIFY`                                             | قوالب قوية؛ لغة جديدة للفريق                          |
| **Paged.js**                             | https://pagedjs.org                                        | عبر المتصفح                                                           | CSS Paged Media                                       |
| pdfmake / ReportLab (OSS)                | http://pdfmake.org · https://www.reportlab.com/opensource/ | **يحتاج معالجة shaping/bidi يدوية غالبًا `TO VERIFY`**                 | **غير مفضّل للعربية**                                  |
| wkhtmltopdf                              | —                                                          | —                                                                     | **مستبعد (0.3)**                                      |

- **التراخيص:** `TO VERIFY` لكل أداة (WeasyPrint BSD متوقع، Chromium/Playwright Apache متوقع، ReportLab OSS و«PLUS» التجارية متمايزان).
- **معيار قبول (من المرجع A9):** اختبار PDF عربي حقيقي (اتجاه، تشبيك، أرقام، جداول RTL، ترقيم صفحات) على نماذج فعلية قبل اعتماد الأداة.
- **البديل المدفوع:** خدمة PDF مُدارة (`TO VERIFY`). **Trigger:** `TRG-USAGE` (وقت/ذاكرة الـrendering).

### 11.2 الخطوط العربية (ترخيص OFL غالبًا — `TO VERIFY`)

Noto Sans Arabic https://fonts.google.com/noto/specimen/Noto+Sans+Arabic · Noto Naskh Arabic · Cairo https://fonts.google.com/specimen/Cairo · Tajawal · IBM Plex Sans Arabic https://fonts.google.com/specimen/IBM+Plex+Sans+Arabic · Amiri https://fonts.google.com/specimen/Amiri · ترخيص SIL OFL https://openfontlicense.org (يُتحقق من نص كل خط). **تُضمَّن الخطوط داخل PDF وتُستضاف ذاتيًا** (لا اعتماد على CDN خارجي في التقارير).

### 11.3 الرسوم البيانية

| الأداة                                     | الرابط                                                                    | ملاحظات                                    |
| ------------------------------------------ | ------------------------------------------------------------------------- | ------------------------------------------ |
| Apache ECharts                             | https://echarts.apache.org                                                | RTL/الخطوط العربية قابلة للضبط `TO VERIFY` |
| Chart.js                                   | https://www.chartjs.org                                                   | بسيط؛ RTL يحتاج ضبط                        |
| D3 / Vega-Lite                             | https://d3js.org · https://vega.github.io/vega-lite/                      | مرونة عالية                                |
| matplotlib + arabic-reshaper + python-bidi | https://matplotlib.org · https://github.com/mpcabd/python-arabic-reshaper | للتقارير المولّدة بـPython                  |

- **توليد server-side:** headless Chromium أو SVG عبر resvg https://github.com/linebender/resvg. التراخيص `TO VERIFY`.
- **بدائل التصدير:** DOCX/XLSX عبر مكتبات OSS (مثل exceljs https://github.com/exceljs/exceljs، `TO VERIFY` التراخيص).
- **Looker Studio connector (جهة العميل، P3):** https://developers.google.com/looker-studio — الشروط `TO VERIFY`.
- **R0/R1.**

---

## 12) Local & Maps (فئة مضافة) → يخدم A8

> **سبب الإضافة:** A8 يعتمد على خرائط وعناوين؛ هذه هي المصادر المفتوحة المتاحة.

| المصدر                                            | الاستخدام                | الرابط                                                                  | الحد/الشرط (`TO VERIFY`)                                                                                                             | الحالة    |
| ------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| **OpenStreetMap data**                            | عناوين/POI/مدن الخليج    | https://www.openstreetmap.org/copyright                                 | ODbL + attribution؛ جودة بيانات الخليج `TO VERIFY`                                                                                   | R1        |
| **Nominatim (geocoding)**                         | تحويل العناوين           | https://operations.osmfoundation.org/policies/nominatim/                | **الخادم العام لا يناسب الاستخدام الكثيف؛ يلزم self-host أو مزوّد `TO VERIFY`**                                                       | R1        |
| **Overpass API**                                  | استعلام POI              | https://overpass-api.de                                                 | سياسة استخدام عادل `TO VERIFY`                                                                                                       | R1        |
| **GeoNames**                                      | قائمة مدن/أحياء          | https://www.geonames.org                                                | CC BY `TO VERIFY`                                                                                                                    | R1        |
| **Overture Maps / Foursquare Open Source Places** | مقارنة NAP مع POI مفتوحة | https://overturemaps.org · https://opensource.foursquare.com/os-places/ | التراخيص وجودة التغطية الخليجية `TO VERIFY`                                                                                          | R1        |
| **Google Places API**                             | تفاصيل أماكن             | https://developers.google.com/maps/billing-and-pricing/pricing          | الحدود المجانية `TO VERIFY`؛ **شروط التخزين/العرض مع خرائط غير Google قيد `TO VERIFY`** https://cloud.google.com/maps-platform/terms | R1 — مؤجل |
| **GBP API**                                       | بيانات الفرع المملوكة    | (3.5)                                                                   | موافقة                                                                                                                               | F1        |

- **Local Grid (خريطة ترتيب بنقاط جغرافية):** **لا مصدر مجاني شرعي** (يحتاج SERP/Maps provider بإحداثيات) → **مؤجل للدفع**.
- **NAP consistency مجانًا:** ما نقارنه: GBP (للمالك) + موقع العميل (schema/صفحة Contact) + OSM/Overture/Foursquare (جزئي) + إدخال يدوي لدلائل أخرى. **جزئي بالضرورة.**
- **البديل المدفوع:** Local SERP/Maps provider. **Trigger:** `TRG-CLIENTS ∨ TRG-MRR`.

---

## 13) إشارات الدومين والكيان والتاريخ (فئة مضافة) → يخدم A7، B5، D4

| المصدر                                | الاستخدام                           | الرابط                                        | ملاحظات (`TO VERIFY`)                                       |
| ------------------------------------- | ----------------------------------- | --------------------------------------------- | ----------------------------------------------------------- |
| **RDAP**                              | عمر الدومين/المسجّل                  | https://about.rdap.org                        | بروتوكول رسمي؛ قيود بعض الـTLDs (مثل نطاقات الخليج) وتوفرها |
| **Wayback Machine APIs**              | تاريخ محتوى/وجود الصفحة             | https://archive.org/help/wayback_api.php      | حدود الاستخدام والشروط                                      |
| **HTTP Archive** (BigQuery/Reports)   | اتجاهات تقنية عامة                  | https://httparchive.org                       | حصة BigQuery                                                |
| **Wappalyzer-fork / webappanalyzer**  | كشف تقنيات موقع المنافس (CMS، CDN…) | https://github.com/enthec/webappanalyzer      | الترخيص والجودة `TO VERIFY` (المشروع الأصلي تغيّر ترخيصه)    |
| **Knowledge Graph API**               | (8.11)                              | https://developers.google.com/knowledge-graph | الحصة                                                       |
| **Tranco / Majestic Million / Radar** | (6.5/6.6)                           | —                                             | تراخيص                                                      |

- **القيمة:** تحسين A7 (مقارنة المنافس: عمر، تقنيات، سلطة تقريبية) وB5 (كيانات).
- **R1.** **البديل المدفوع:** مزوّد بيانات المنافسين (`TO VERIFY`). **Trigger:** `TRG-QUALITY`.

---

## 14) قنوات التنبيه (فئة مضافة) → يخدم D3

| القناة                                   | الرابط                                                                                                             | الحد/الشرط (`TO VERIFY`)                        | الحالة   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- | -------- |
| In-app                                   | —                                                                                                                  | —                                               | F0 — P1  |
| البريد                                   | (10.5)                                                                                                             | حدود المزوّد                                     | P1       |
| **Telegram Bot API**                     | https://core.telegram.org/bots/api                                                                                 | حدود الإرسال https://core.telegram.org/bots/faq | F2 — P2  |
| **Slack Incoming Webhooks**              | https://api.slack.com/messaging/webhooks                                                                           | شروط توزيع تطبيق Slack إن لزم                   | F2 — P2  |
| **Discord webhooks**                     | https://discord.com/developers/docs/resources/webhook                                                              | شروط                                            | F2 — P3  |
| **Microsoft Teams (Workflows/webhooks)** | https://learn.microsoft.com/en-us/microsoftteams/platform/webhooks-and-connectors/what-are-webhooks-and-connectors | تغيّر الواجهات `TO VERIFY`                       | P3       |
| **Web Push (VAPID)**                     | https://web.dev/push-notifications-overview/                                                                       | دعم المتصفحات                                   | F0 — P3  |
| **Webhooks موقّعة (داخلي)**               | —                                                                                                                  | —                                               | F0 — P2  |
| **WhatsApp Business Platform**           | https://business.whatsapp.com/products/platform-pricing                                                            | **مدفوع** (تسعير `TO VERIFY`)                   | **مؤجل** |
| **SMS**                                  | —                                                                                                                  | **مدفوع**                                       | **مؤجل** |

- **Trigger للمدفوع (WhatsApp/SMS):** `TRG-CLIENTS ∨ TRG-MRR` + طلب سوقي موثّق (`TRG-QUALITY`).

---

## 15) إشعار المحركات بالتحديث / الفهرسة (فئة مضافة) → يخدم A1، A9

| المصدر                            | الاستخدام                           | الرابط                                 | ملاحظات                                                                                   |
| --------------------------------- | ----------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------- |
| **IndexNow**                      | إشعار Bing/Yandex وغيرها بتغيّر URLs | https://www.indexnow.org/documentation | بروتوكول مفتوح؛ **مشاركة Google فيه `TO VERIFY`**؛ قيمة للعميل: تسريع الفهرسة خارج Google |
| **Bing Webmaster URL Submission** | تقديم URLs                          | (3.4)                                  | حصة `TO VERIFY`                                                                           |
| **Sitemaps**                      | إعلام عبر sitemap + robots          | https://www.sitemaps.org/protocol.html | ping القديم لـGoogle: حالته `TO VERIFY`                                                   |
| **Google Indexing API**           | —                                   | —                                      | **ممنوع لغير الأنواع المسموحة (0.3)**                                                     |

- **القيمة:** ميزة مجانية للعميل تعزز الظهور في محركات تدعم IndexNow؛ **لا ادعاء أثر على Google.** R0.

---

## 16) مبادئ عابرة للفئات

### 16.1 Client-Owned & BYOK (Bring Your Own Key/Account)

- **المبدأ:** كل ما يمكن أن يُقرأ من حسابات العميل (F1) **يُقرأ بتفويضه**؛ وكل مصدر مدفوع يمكن أن **يُربط بمفتاح/حساب العميل** (BYOK) فتكون تكلفته عليه لا علينا.
- **ما يدعم BYOK:** مفاتيح LLM (Gemini/OpenAI/Anthropic/Perplexity)، حساب Google Ads (Keyword Planner)، مفتاح SERP provider، حساب GSC/GA4/GBP/Bing.
- **الأمان:** المفاتيح تُخزَّن مشفرة (آلية P0، `TO VERIFY`) في `sv_integration_connections`، **ولا تظهر في logs**، وتُحدَّد صلاحياتها بأدنى نطاق، ويمكن إلغاؤها من الـUI؛ حدّ الاستهلاك لكل مفتاح يُعلن للعميل.
- **القيمة:** يفتح GEO وSERP للعملاء الجادين **بدون كلفة علينا** ويُسهّل الانتقال لاحقًا (نفس الـProvider interface).
- **المخاطر:** تعقيد الإعداد على العميل؛ إساءة استخدام المفاتيح؛ اختلاف شروط المزوّد عند استخدام مفتاح العميل من تطبيقنا (`TO VERIFY`).

### 16.2 الامتثال ومعالجة البيانات

- **الخصوصية:** نص سياسة الخصوصية يوضح ما يُقرأ من GSC/GA4/GBP وسبب ذلك وعدد مرات الاستيراد وكيفية الحذف.
- **حذف البيانات** عند إلغاء الربط/الحساب (سياسة retention في config)؛ **متطلبات المنطقة (السعودية/الإمارات…)** لنقل/تخزين البيانات `TO VERIFY` قانونيًا.
- **بيانات الأطراف الثالثة** (نتائج SERP، إجابات AI، نصوص منتديات): تُخزَّن كـdata غير موثوق، ولا تُعرض حرفيًا بحجم يخالف شروط مصدرها، ولا تُعاد بيعها (`TO VERIFY` حسب مزوّد).
- **الزحف:** User-Agent مُعرِّف، روابط تواصل، احترام robots.txt وrate limiting، وإتاحة طريقة منع (opt-out) لأصحاب المواقع.

### 16.3 الشفافية في الـUI (Provenance Labels)

كل رقم يعرض: **المصدر · الطريقة · تاريخ الجلب · الدقة/القيد** (مثال: «Rank — Search Console (متوسط) — آخر تحديث …»، «Demand — مؤشر تقديري»، «Backlinks — domain-level تقريبي — Common Crawl — تاريخ البيانات …»). يُخزَّن في `sv_data_provenance` (ب-5). هذا يحمي الثقة ويتسق مع قاعدة «لا ادعاءات».

### 16.4 ضبط التكلفة وإساءة الاستخدام

- حصص لكل خطة/مشروع (D5 في المرجع) + **circuit breaker** + caching طويل لنتائج SERP/AI وPSI/CrUX + dedup للطلبات المتطابقة بين العملاء حيث يسمح الترخيص (`TO VERIFY` شروط كل مزوّد على المشاركة بين العملاء).
- Turnstile + حدود IP/org للتسجيل.
- لوحة تكلفة داخلية (`sv_provider_usage`) تقارن **تكلفة المستخدم التجريبي** بقيمته.

---

# (أ) مصفوفة التغطية: كل بند في `search-visibility-spec.md`

**الرموز:** ✅ **كامل مجانًا** · ◐ **جزئي** (ما يُبنى مجانًا وما يتأجل مذكور) · ⏳ **مؤجل لحد الدفع**

| البند                      | الحالة | ما يُبنى مجانًا                                                                                                                     | ما يتأجل ولماذا                                                    | المصادر             | Trigger الترقية                          |
| -------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------- | ---------------------------------------- |
| **A1** Site Audit          | ✅     | كل الفحوصات (1–11) + JS rendering (P2)                                                                                            | — (التكلفة: compute)                                               | 1.1–1.9             | `TRG-USAGE` (compute)                    |
| **A2** CWV والأداء         | ✅     | LCP/INP/CLS (CrUX+PSI)، lab، mobile checks داخلية                                                                                 | RUM خاص (P3)؛ بيانات CrUX غائبة للمواقع الصغيرة                    | 2.1–2.6             | `TRG-QUALITY`                            |
| **A3** Keyword Research    | ◐      | طلب فعلي من GSC، Demand Index، intent، clustering، تطبيع عربي/لهجات، اتجاهات (إن قُبل Trends alpha)، Keyword Planner (`TO VERIFY`) | **حجم/CPC/Difficulty دقيقة** لكلمات عامة: لا مصدر مجاني شرعي       | 3.1، 4.1–4.10، 9    | `TRG-QUALITY ∧ (TRG-CLIENTS ∨ TRG-MRR)`  |
| **A4** Rank Tracking       | ◐      | **GSC Rank Mode** (متوسط، دولة/جهاز، تاريخ، رابحون/خاسرون)، استيراد CSV                                                           | **قياس يومي دقيق لكلمات عشوائية، مدينة، جهاز، منافسون، SoV حقيقي** | 5.1، 5.6            | `TRG-CLIENTS ∨ TRG-MRR` (أول مدفوع)      |
| **A5** On-page & Content   | ◐      | تحليل الصفحة، Content score، محرر وتوصيات، gap مقابل **URLs منافسين يدخلها المستخدم** (يزحفها رصد)                                | **Top 10 تلقائي** من SERP                                          | 1.1، 1.6، 9، 8.4    | مع A4                                    |
| **A6** Backlinks           | ◐      | روابط الموقع من GSC/Bing (CSV/API)، anchors، جديد/مفقود بين snapshots، مؤشرات domain-level (CC Graph/OPR)، disavow candidates     | **فهرس روابط شامل، gap URL-level مع المنافسين**                    | 6.1–6.9             | `TRG-QUALITY ∧ (TRG-CLIENTS ∨ TRG-MRR)`  |
| **A7** Competitor Analysis | ◐      | مقارنة تقنية/محتوى (crawl)، مؤشرات سلطة تقريبية، تقنيات الموقع                                                                    | **keyword gap، زيارات تقديرية**                                    | 1.1، 6.4–6.6، 13    | مع A4 + backlinks                        |
| **A8** Local SEO           | ◐      | GBP (بعد موافقة API)، NAP جزئي (OSM/Overture/يدوي)، قائمة مدن الخليج                                                              | **Local Grid**                                                     | 3.5، 12             | `TRG-CLIENTS ∨ TRG-MRR`                  |
| **A9** التقارير            | ✅     | PDF + white-label + جدولة + GSC + GA4                                                                                             | —                                                                  | 3.1، 3.3، 11، 10.5  | `TRG-USAGE`                              |
| **B1** AI Visibility       | ◐      | Gemini (طبقة مجانية، بدون بحث حي) + BYOK + Assisted Capture + **AI Referral (GA4)** + زيارات AI crawlers                          | ChatGPT/Perplexity/Claude/Copilot/AI Overviews **على نطاق**        | 8.1–8.9             | `TRG-CLIENTS ∨ TRG-MRR` / BYOK           |
| **B2** Prompt Tracking     | ◐      | مكتبة prompts، versioning، اقتراحات (GSC/أسئلة)، جدولة                                                                            | **حجم التشغيل** محدود بحصص المحرك المجاني                          | 8.1، 8.4، 4.1       | `TRG-USAGE`                              |
| **B3** Citation Analysis   | ◐      | تحليل المصادر من العيّنات المتاحة (Assisted/BYOK)، تصنيف نوع المصدر                                                                | **مصادر Gemini مع Grounding** (غير متاح مجانًا)، وبقية المحركات     | 8.1، 8.9، 5.5       | مع B1                                    |
| **B4** AI SoV + Sentiment  | ◐      | Sentiment (نماذج مفتوحة)، SoV على العيّنات المتاحة                                                                                 | تمثيلية SoV تتحسن بالدفع                                           | 8.4                 | `TRG-QUALITY`                            |
| **B5** GEO Readiness       | ✅     | crawlers، llms.txt، entities، chunkability، لا-JS                                                                                 | —                                                                  | 8.5، 8.6، 8.10–8.12 | —                                        |
| **B6** توصيات GEO          | ✅     | توليد بنماذج مفتوحة/Gemini free (جودة متفاوتة)                                                                                    | —                                                                  | 8.1، 8.4            | `TRG-QUALITY`                            |
| **B7** المزوّدون والتكلفة   | ✅     | تسجيل التكلفة والسقف داخليًا                                                                                                       | —                                                                  | ب-5                 | —                                        |
| **C1** On-page AEO         | ✅     | كل الفحوصات                                                                                                                       | —                                                                  | 1.6، 9              | —                                        |
| **C2** Structured Data     | ✅     | فحص/توليد/تحقق (schema.org + قواعد Google) + URL Inspection للتحقق الفعلي                                                         | —                                                                  | 7.1–7.5             | —                                        |
| **C3** SERP Features       | ⏳     | **GSC searchAppearance** لما يظهر به موقع العميل (`TO VERIFY`)                                                                    | Featured Snippet/PAA/AI Overviews/Knowledge/Video لعامة الكلمات    | 5.1، 5.8            | `TRG-CLIENTS ∨ TRG-MRR`                  |
| **C4** Snippet Gap         | ⏳     | —                                                                                                                                 | يحتاج SERP provider                                                | —                   | مع C3                                    |
| **C5** استخراج الأسئلة     | ◐      | GSC queries، Wikipedia/Wikidata، StackExchange، تنويعات بنموذج مفتوح                                                              | **PAA/Autosuggest** (R2/مدفوع)                                     | 4.1، 4.5، 4.7       | `TRG-RISK` يحسم Autosuggest؛ PAA مع SERP |
| **C6** اقتراحات المحتوى    | ✅     | إعادة صياغة + FAQ + JSON-LD                                                                                                       | الطول المثالي (`TO VERIFY`)                                        | 8.1، 8.4، 7         | `TRG-QUALITY`                            |
| **C7** Voice Readiness     | ✅     | فحوصات داخلية                                                                                                                     | —                                                                  | 2، 7                | —                                        |
| **C8** E-E-A-T             | ✅     | إشارات داعمة                                                                                                                      | —                                                                  | 1.6، 7، 8.10        | —                                        |
| **D1** Scores              | ✅     | إطار داخلي، يستثني المكوّنات الغائبة                                                                                               | —                                                                  | —                   | —                                        |
| **D2** Dashboard           | ✅     | يعرض ما تتيحه المصادر، وحالات «غير متاح» واضحة                                                                                    | —                                                                  | 16.3                | —                                        |
| **D3** التنبيهات           | ✅     | للمقاييس المتاحة؛ قنوات: in-app/بريد/Telegram/Slack/webhook                                                                       | WhatsApp/SMS                                                       | 14                  | `TRG-CLIENTS ∨ TRG-MRR`                  |
| **D4** Benchmark           | ✅     | عمل بحثي يدوي (جهد، لا تكلفة API)                                                                                                 | —                                                                  | 13                  | —                                        |
| **D5** المصادر والحصص      | ✅     | إطار الحصص والقياس والتبديل                                                                                                       | —                                                                  | ب                   | —                                        |

**الخلاصة:**

- **✅ كامل مجانًا:** A1, A2, A9, B5, B6, B7, C1, C2, C6, C7, C8, D1–D5.
- **◐ جزئي:** A3, A4, A5, A6, A7, A8, B1–B4, C5.
- **⏳ مؤجل لحد الدفع:** C3, C4 (ومعها الأجزاء المذكورة في A4/A7/A8).
- **أول بند مدفوع منطقي:** **SERP provider** (يفتح A4/A5/A7/C3/C4/C5 معًا)، ثم **LLM مدفوع (Gemini Paid)** للـGEO، ثم **Backlinks**، ثم **Local Grid**.

---

# (ب) تصميم Provider Interface (مجاني الآن ← مدفوع بتغيير config)

> الشيفرة أدناه **توضيحية** (TypeScript-style)؛ لغة وإطار الـP0 `TO VERIFY`. المبدأ مثل `PaymentProvider`: واجهة موحدة، تطبيقات متعددة، واختيار بالـconfig، بلا تغيير في الـUI أو الجداول.

## ب-1) الأنواع المشتركة

```ts
// الغلاف الموحّد لأي نتيجة من أي مزوّد
interface ProviderResult<T> {
  data: T;
  provenance: {
    providerId: string; // 'gsc' | 'serpvendor_x' | 'gemini_free' ...
    method: string; // 'api' | 'client_owned' | 'assisted' | 'estimate' | 'self_hosted'
    fetchedAt: string; // ISO
    dataAsOf?: string; // تاريخ البيانات نفسها (قد يختلف عن fetchedAt)
    freeTier: "F0" | "F1" | "F2" | "F3" | "F4" | "paid";
    precision: "exact" | "average" | "estimate" | "proxy"; // يظهر في الـUI
    notes?: string[]; // مثل: 'no-live-search', 'domain-level-only'
  };
  usage: { units: number; unit: string; estCostUsd?: number }; // يغذّي sv_provider_usage
  confidence?: number; // 0..1 إن انطبق
}

// ما يدعمه المزوّد — يقرأه الـUI والـscheduler لتفعيل/تعطيل الميزات
interface Capabilities {
  [key: string]: boolean | string[] | number | "TO_VERIFY";
}

interface Provider {
  id: string;
  category: ProviderCategory;
  capabilities(): Capabilities;
  health(): Promise<{ ok: boolean; reason?: string; quotaRemaining?: number }>;
  estimateCost(req: unknown): { units: number; unit: string; estCostUsd?: number };
}

type ProviderErrorCode =
  | "QUOTA_EXHAUSTED"
  | "RATE_LIMITED"
  | "AUTH_REVOKED"
  | "NOT_ENTITLED"
  | "UNSUPPORTED_CAPABILITY"
  | "UPSTREAM_ERROR"
  | "TOS_BLOCKED"
  | "NO_DATA";
// NO_DATA ≠ صفر: تُعرض «لا بيانات» لا قيمة (قاعدة المرجع A2/A4/A6)
```

## ب-2) الواجهات حسب الفئة

| #   | الواجهة                                                                                                       | الفئة  | تطبيقات مجانية (الآن)                                                                                              | تطبيقات مدفوعة (لاحقًا)                                          |
| --- | ------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| I1  | `CrawlProvider`                                                                                               | 1      | `InternalCrawler` (Scrapy/Crawlee + Playwright)                                                                    | `ManagedCrawler` (`TO VERIFY`)                                  |
| I2  | `PerformanceProvider`                                                                                         | 2      | `PsiProvider`, `CruxProvider`, `LighthouseLocal`                                                                   | `RumProvider` (`TO VERIFY`)، رفع حصة PSI                        |
| I3  | `OwnedDataProvider` (ينقسم: `SearchPerformanceSource`, `AnalyticsSource`, `LocalProfileSource`, `LinkSource`) | 3      | `GscSource`, `Ga4Source`, `BingWmtSource`, `GbpSource`, `CsvUploadSource`                                          | `BigQueryExportSource` (جهة العميل)                             |
| I4  | `KeywordMetricsProvider`                                                                                      | 4      | `GscDemandProvider`, `KeywordPlannerProvider`(`TO VERIFY`), `WikiPageviewsProvider`, `DemandIndexProvider` (داخلي) | `PaidKeywordMetricsProvider` (`TO VERIFY`)                      |
| I5  | `QuestionSourceProvider`                                                                                      | 4      | `GscQuestionSource`, `WikidataSource`, `StackExchangeSource`, `LlmVariantSource`                                   | `SerpPaaSource` (عبر I6)، `AutosuggestSource` (R2—OFF)          |
| I6  | `SerpProvider`                                                                                                | 5      | `GscRankProvider` (capabilities محدودة), `ManualRankImport`                                                        | `VendorSerpProvider` × N (`TO VERIFY`)                          |
| I7  | `BacklinkProvider`                                                                                            | 6      | `CcGraphProvider`, `OpenPageRankProvider`, `GscLinksCsv`, `BingLinksProvider`                                      | `VendorBacklinkProvider` (`TO VERIFY`)                          |
| I8  | `SchemaValidationProvider`                                                                                    | 7      | `InternalSchemaValidator`, `GscUrlInspection`                                                                      | —                                                               |
| I9  | `LlmProvider` (للتحليل) و`AnswerEngineProvider` (لقياس المحركات)                                              | 8      | `GeminiFree`, `SelfHostedOllama`, `ByokProvider`, `AssistedCapture`                                                | `GeminiPaid`, `OpenAi`, `Anthropic`, `Perplexity` (`TO VERIFY`) |
| I10 | `ArabicNlpProvider`                                                                                           | 9      | `InternalNormalizer`, `CamelToolsProvider`                                                                         | `CloudNlpProvider` (`TO VERIFY`)                                |
| I11 | `ReportRenderer` + `NotificationProvider`                                                                     | 11، 14 | `ChromiumPdf`/`WeasyPrint`؛ `EmailProvider`, `Telegram`, `Slack`, `Webhook`                                        | `ManagedPdf`؛ `WhatsApp`, `Sms`                                 |
| I12 | `InfraAdapters`: `QueuePort`, `StoragePort`, `EmailPort`, `DbPort`                                            | 10     | خدمات مجانية أو ما في P0                                                                                           | نفس الخدمات بباقات أعلى                                         |

```ts
// أهم واجهتين (باقي الواجهات بنفس النمط)

interface SerpProvider extends Provider {
  capabilities(): {
    organicRank: boolean;
    exactDailyCheck: boolean; // GscRankProvider = false
    arbitraryKeywords: boolean; // GscRankProvider = false (فقط استعلامات ظهرت)
    cityLevel: boolean;
    devices: ("desktop" | "mobile")[];
    features: (
      | "featured_snippet"
      | "paa"
      | "ai_overview"
      | "knowledge_panel"
      | "video"
      | "images"
      | "local_pack"
    )[];
    competitors: boolean;
    maxDepth: number | "TO_VERIFY";
  };
  getRanking(req: {
    keyword: string;
    country: string;
    city?: string;
    device: "desktop" | "mobile";
    lang: "ar" | "en" | string;
    depth?: number;
  }): Promise<ProviderResult<SerpSnapshot>>;
}

interface AnswerEngineProvider extends Provider {
  capabilities(): {
    engine: "gemini" | "chatgpt" | "perplexity" | "claude" | "copilot" | "ai_overviews" | string;
    method: "api" | "api_grounded" | "assisted" | "proxy_model"; // يُعرض في الـUI (وسم الطريقة)
    returnsCitations: boolean;
    liveSearch: boolean; // GeminiFree = false
    deterministicControls: boolean; // temperature/seed — TO_VERIFY
    dataUsedToImproveProduct: boolean | "TO_VERIFY"; // GeminiFree = true (✔ بالصفحة)
  };
  ask(req: {
    prompt: string;
    lang: string;
    country?: string;
    samples: number;
  }): Promise<ProviderResult<AiAnswerSample[]>>;
}
```

**قواعد الواجهات:**

1. **لا شيفرة منتج تستورد SDK مزوّد مباشرة** — فقط الواجهة (يُفرض بقاعدة lint).
2. **Capabilities تحكم الـUI:** إن كان `exactDailyCheck=false` يختفي خيار «يومي» ويظهر «حسب توفر البيانات»؛ إن كان `cityLevel=false` يختفي حقل المدينة.
3. **`precision` إلزامي** ويظهر في الـUI (16.3).
4. المزوّدون ذوو الخطر (`TOS_BLOCKED`/R2) **يسجَّلون لكن `enabled=false`** ولا يمكن تفعيلهم إلا بـflag قانوني موثّق.

## ب-3) الـRegistry والاختيار والـFallback

```ts
interface ProviderBinding {
  category: ProviderCategory; // 'serp', 'llm', ...
  scope: "global" | { orgId: string } | { projectId: string };
  mode: "free" | "paid" | "hybrid";
  chain: { providerId: string; role: "primary" | "fallback" | "shadow"; enabled: boolean }[];
  budget: { monthlyUsdCap?: number; perRunCap?: number };
}
// ترتيب التحليل: project → org → global (BYOK للعميل يطغى عندما يتوفر)

async function resolve<T>(cat, req, ctx): Promise<ProviderResult<T>> {
  for (const link of bindingFor(cat, ctx).chain.filter((l) => l.enabled && l.role !== "shadow")) {
    const p = registry.get(link.providerId);
    if (!meetsCapabilities(p, req)) continue; // يتخطى غير القادر
    if (!quota.allow(p, req)) continue; // حصة/سقف
    if (breaker.isOpen(p)) continue; // circuit breaker
    try {
      const res = await p.exec(req);
      usage.record(p, res.usage); // sv_provider_usage
      provenance.save(res); // sv_data_provenance
      shadowRun(cat, req, ctx); // مقارنة اختيارية مع shadow
      return res;
    } catch (e) {
      breaker.onError(p, e); /* وجّه للـfallback */
    }
  }
  throw new ProviderError("NO_DATA" /* أو UNSUPPORTED_CAPABILITY */);
}
```

## ب-4) مثال Config (قابل للتعديل بدون نشر)

```yaml
providers:
  serp:
    mode: free # free | paid | hybrid
    chain:
      - { id: gsc_rank, role: primary, enabled: true }
      - { id: manual_csv, role: fallback, enabled: true }
      - { id: serp_vendor_a, role: primary, enabled: false } # يُفعَّل عند TRG-*
    budget: { monthly_usd_cap: 0 }
  llm_analysis:
    mode: free
    chain:
      - { id: selfhosted_oss, role: primary, enabled: true }
      - {
          id: gemini_free,
          role: fallback,
          enabled: true,
          flags: { allow_client_confidential: false },
        } # الطبقة المجانية تُستخدم لتحليل العام فقط
      - { id: gemini_paid, role: fallback, enabled: false }
  answer_engines:
    chain:
      - { id: gemini_free_api, engine: gemini, enabled: true } # بدون بحث حي
      - { id: byok_openai, engine: chatgpt, enabled: true, requires: client_key }
      - { id: assisted_capture, engine: any, enabled: true }
  backlinks:
    chain:
      - { id: gsc_links_csv, enabled: true }
      - { id: bing_links, enabled: true }
      - { id: cc_graph, enabled: true, precision: estimate }
      - { id: openpagerank, enabled: true, precision: estimate }
  suggest:
    chain:
      - { id: google_autocomplete, enabled: false, legal_flag: R2 } # OFF حتى مراجعة
switch_policy: # انظر 0.4 — القيم من الـOwner
  serp: { T_clients: null, T_mrr: null, T_util_pct: null, T_util_days: null }
```

## ب-5) الجداول الجديدة (كلها `sv_`، ولا تعديل على P0)

> **تُضاف إلى** جداول المرجع (`sv_data_providers`, `sv_provider_usage`, `sv_plan_limits`, `sv_integration_connections`) — لا تتكرر.

| الجدول                      | الغرض                                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sv_provider_bindings`      | ربط (فئة × نطاق) بسلسلة المزوّدين، الوضع (free/paid/hybrid)، السقف                                                                                |
| `sv_provider_capabilities`  | آخر capabilities معلنة/مختبرة لكل مزوّد (تحكم الـUI)                                                                                              |
| `sv_provider_quota_windows` | حالة الحصص اللحظية (نافذة، مستهلك، متبقي) لقرارات `quota.allow`                                                                                  |
| `sv_provider_health`        | سجل الصحة والـcircuit breaker وأحداث `TRG-RISK`                                                                                                  |
| `sv_provider_policies`      | معاملات `TRG-*` (`T_clients`, `T_mrr`, `T_util_pct`…) لكل فئة — قيم الـOwner                                                                     |
| `sv_provider_switch_log`    | كل تبديل: من/إلى، السبب (أي trigger)، من وافق، مقارنة shadow                                                                                     |
| `sv_source_licenses`        | سجل التراخيص والشروط لكل مصدر/مكتبة/نموذج: الترخيص، نطاق الاستخدام التجاري، attribution، رابط، **تاريخ آخر تحقق**، المراجِع، مستوى المخاطرة R0–R3 |
| `sv_data_provenance`        | بصمة المصدر لكل قياس: المزوّد، الطريقة، تاريخ الجلب/البيانات، الدقة، ملاحظات — لعرض الوسوم (16.3)                                                 |
| `sv_shadow_comparisons`     | نتائج تشغيل مزوّدين بالتوازي لقياس الفرق قبل التبديل                                                                                              |
| `sv_client_credentials`     | (إن لم تكفِ `sv_integration_connections`) مفاتيح BYOK مشفّرة، نطاقها، سقف استهلاكها                                                                |
| `sv_manual_imports`         | سجل ملفات CSV/الـcaptures اليدوية (المصدر، المستخدم، التاريخ)                                                                                    |
| `sv_demand_index_configs`   | صيغة وأوزان Estimated Demand Index بنسخ                                                                                                          |

**قواعد التصميم:** أعمدة `provider_id` و`source` و`precision` تُضاف **في الجداول الجديدة** المذكورة في المرجع (`sv_rank_checks`, `sv_keyword_metrics`, `sv_backlinks`, `sv_prompt_runs`…) منذ بنائها، لا بالتعديل لاحقًا. أي جدول يخزن بيانات طرف ثالث يحمل `retention_until`.

## ب-6) Runbook التبديل (مجاني → مدفوع)

1. **قياس:** تغذية `sv_provider_policies` من الدخل/العملاء/الاستهلاك؛ `TRG-*` يُقيَّم يوميًا ويُنبّه Owner (لا تبديل تلقائي للإنفاق).
2. **تقييم قانوني/عقدي** للمزوّد المرشح (الشروط، التخزين، white-label، إعادة العرض) → `sv_source_licenses`.
3. **Shadow run:** تفعيل المرشح بدور `shadow` لمدة نافذة؛ تسجيل الفروق في `sv_shadow_comparisons`.
4. **Cutover على نطاق ضيق:** مشروع/خطة واحدة (`scope`) ثم توسيع تدريجي.
5. **تبديل الدور:** `primary` ← المدفوع، `fallback` ← المجاني، وإبقاء السقف.
6. **مراجعة بعد التبديل:** تكلفة فعلية مقابل الدخل المنسوب؛ إمكانية العودة للمجاني عند `TRG-RISK`.

---

# (ج) ترتيب بناء MVP بتكلفة صفر بعد P0

> **مبدأ الترتيب:** (١) ما هو F1 (بيانات العميل) أولًا لأنه الأعلى قيمة والأقل كلفة، (٢) ما هو F0 داخلي ثانيًا، (٣) ما يعتمد على حصص (F2) ثالثًا، (٤) ما يحتاج دفعًا يُترك. المراحل متوافقة مع S0–S8 في المرجع. **لا تقديرات زمنية** (`TO VERIFY` من الفريق).

| المرحلة                                  | المحتوى                                                                                                                                                                       | يقابل (المرجع)      | مصادر                    | معيار الإنجاز                                                            | تكلفة المزوّد  |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------ | ------------------------------------------------------------------------ | ------------- |
| **DS0 — الأساس**                         | `sv_sites` + التحقق من الملكية، **Provider abstraction (ب-1…ب-4)**، جداول ب-5 الأساسية، `sv_provider_usage`/حصص، Provenance labels، سجل التراخيص، قرار البنية (10) متسق مع P0 | S0                  | 10، 16                   | أي مزوّد وهمي يمكن تبديله بالـconfig؛ كل رقم يحمل وسم مصدره               | صفر           |
| **DS1 — Client-Owned**                   | OAuth + GSC (Performance + Sitemaps + URL Inspection) + GA4 + Bing WMT، **GSC Rank Mode** (A4)، استخراج طلب فعلي (A3)، استيراد CSV                                            | S1 (جزء)            | 3، 5.1، 5.6              | مشروع متحقق يعرض ترتيب GSC وتاريخه وكلمات رابحة/خاسرة                    | صفر           |
| **DS2 — Audit + Performance**            | A1 (فحوصات P1)، A2 (PSI + CrUX)، Core rules engine، Site health score                                                                                                         | S1                  | 1، 2                     | Crawl run كامل مع issues قابلة للتصدير؛ CWV بحالة «لا بيانات» عند الغياب | compute فقط   |
| **DS3 — AEO + Readiness**                | C1، C2 (فحص/توليد + URL Inspection)، B5 (crawlers/llms.txt/entities)، C7، C8                                                                                                  | S3 (جزئي) + S4 (B5) | 1، 7، 8.5–8.6، 8.10      | تقرير جاهزية AEO/GEO لموقع حقيقي بدون أي مزوّد مدفوع                      | صفر           |
| **DS4 — تقارير وتنبيهات**                | A9 (PDF عربي مُختبَر + جدولة + GSC/GA4)، D1 (SEO/AEO scores)، D2 (Dashboard)، D3 (in-app + بريد + Telegram/Slack)                                                               | S2                  | 11، 10.5، 14             | PDF عربي سليم؛ تنبيه خسارة ترتيب (من GSC) يعمل بلا ضجيج                  | بريد مجاني    |
| **DS5 — GEO صفري**                       | B2 (مكتبة/versioning/اقتراحات)، **AI Referral (GA4)**، Gemini Free (مع الوسوم والقيود)، Assisted Capture، BYOK (إن توافر)، B4 (sentiment بنموذج مفتوح)، B6                    | S4                  | 8.1، 8.4، 8.7، 8.9، 16.1 | Dashboard GEO يعرض بوضوح الطريقة والدقة والمحركات المغطاة/غير المغطاة    | صفر (حصص)     |
| **DS6 — عمق المحتوى والعربية**           | A5 (على URLs يدخلها المستخدم)، A3 (Demand Index + intent + clustering + تطبيع/لهجات)، C5 (مصادر شرعية)، C6                                                                    | S5                  | 4، 9، 8.4                | فهرس كلمات عربية مطبّع؛ clusters؛ اقتراحات FAQ/JSON-LD                    | صفر / compute |
| **DS7 — روابط ومنافسون (مجانًا ما أمكن)** | A6 (GSC/Bing + CC Graph + OPR + snapshots)، A7 (تقني/سلطة تقريبية)، D4 (Benchmark يدوي)                                                                                       | S6 (جزئي)           | 6، 13                    | بروفايل روابط تقريبي موسوم؛ بدون وعد بالشمول                             | compute       |
| **DS8 — Local (الجزء المجاني)**          | GBP (إن وُفق عليه) + NAP جزئي + مدن الخليج                                                                                                                                     | S7 (جزء)            | 3.5، 12                  | قائمة فروع + تعارضات NAP                                                 | صفر           |
| **بعد دخل**                              | SERP provider ← A4 الدقيق/A5 Top10/A7 gap/C3/C4/C5(PAA)/B1(AIO)                                                                                                               | S1/S3 المؤجل        | 5.2                      | تبديل بالـconfig، shadow run                                             | مدفوع         |
|                                          | LLM مدفوع (Gemini Paid / محركات أخرى)                                                                                                                                         | S4 المتوسع          | 8.1، 8.3                 | —                                                                        | مدفوع         |
|                                          | Backlinks provider                                                                                                                                                            | S6                  | 6                        | —                                                                        | مدفوع         |
|                                          | Local Grid                                                                                                                                                                    | S7                  | 12                       | —                                                                        | مدفوع         |

**قرارات مبكرة قبل DS0:** (١) تأكيد stack الـP0 لاختيار infra (10)، (٢) **مراجعة قانونية** لبنود R1/R2 (Keyword Planner، Autosuggest، Reddit، Cloudflare Radar، تراخيص Farasa/CAMeL data، شروط Gemini Free)، (٣) **التقدم لطلب Google Trends API Alpha** و**طلب وصول GBP API** و**OAuth verification لـGSC/GA4** (لأن لها زمن موافقة غير مضمون)، (٤) تحديد قيم `TRG-*` مع الـOwner.

**[ممنوع الاستخدام قبل التحقق، N08/ADR-009: لا نصوص تسويقية إلا من الميزات المبنية والمختبرة] ما نعد به العميل في النسخة المجانية (مسودة غير معتمدة):** «تحليل تقني كامل، أداء، AEO/Schema، جاهزية GEO، تقارير عربية، ترتيب من Search Console، قياس زيارات الذكاء الاصطناعي، وتتبع GEO محدود بالحصص». **لا نعد بـ:** ترتيب يومي دقيق لأي كلمة، أحجام بحث دقيقة، فهرس روابط شامل، تغطية كل محركات الـAI.

---

# (د) قائمة كل `TO VERIFY`

> كل بند يُحقَّق من الرابط الرسمي، ويُسجَّل: **القيمة، النص المقتبس عن الشرط، التاريخ، المحقِّق** في `sv_source_licenses`. لا يُعتمد أي بند في تسعير أو تسويق أو وعد للعميل قبل إغلاقه.

## د-1) بنود تم الاطلاع عليها (2026-12-04) وتحتاج مراجعة دورية

| #   | الحقيقة                                                                                                            | الرابط                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Custom Search JSON API مغلق للجدد، إيقاف 2027-01-01                                                                | https://developers.google.com/custom-search/v1/overview                                                                                                                             |
| 2   | Bing Search APIs أُوقفت 2025-08-11                                                                                  | https://learn.microsoft.com/en-us/lifecycle/announcements/bing-search-api-retirement                                                                                                |
| 3   | Google Trends API Alpha لمختبرين محدودين                                                                           | https://developers.google.com/search/apis/trends                                                                                                                                    |
| 4   | Gemini Free: المحتوى يُستخدم لتحسين المنتجات؛ Search Grounding غير متاح في الطبقة المجانية للنماذج المعروضة         | https://ai.google.dev/gemini-api/docs/pricing                                                                                                                                       |
| 5   | Google v. SerpApi: دعوى (ديسمبر 2025)، تقارير رفض DMCA (يوليو 2026)، شكوى معدّلة (أغسطس 2026) — **الوضع غير محسوم** | https://blog.google/innovation-and-ai/technology/safety-security/serpapi-lawsuit/ · https://www.searchenginejournal.com/court-dismisses-googles-dmca-claims-against-serpapi/583033/ |

## د-2) بنود لم يتم التحقق منها بعد (حسب الفئة)

### الفئة 1 — الزحف

6. تراخيص: Scrapy، Crawlee، Colly، Playwright، Puppeteer، Lighthouse، Unlighthouse، linkinator، axe-core، Pa11y، Trafilatura، Readability، datasketch، robotstxt (Google)، Protego — كل رابط GitHub في 1.1–1.6.
7. ترخيص ultimate-sitemap-parser (copyleft محتمل) — https://github.com/GateNLP/ultimate-sitemap-parser
8. شروط استخدام SSL Labs API — https://www.ssllabs.com/projects/ssllabs-apis/
9. قانونية جلب صفحات المنافسين العامة (R1) بحسب دول العملاء.
10. تحديث قواعد hreflang/canonical الرسمية — https://developers.google.com/search/docs/specialty/international/localized-versions

### الفئة 2 — الأداء

11. حصص PSI API ومتطلب المفتاح — https://developers.google.com/speed/docs/insights/v5/get-started
12. حصص CrUX API، نافذة البيانات، عتبات الحد الأدنى للزيارات — https://developer.chrome.com/docs/crux/api
13. حصة BigQuery المجانية وتسعير الاستعلام — https://developer.chrome.com/docs/crux/bigquery · https://cloud.google.com/bigquery/pricing
14. ترخيص web-vitals ومتطلبات الموافقة/الخصوصية لـRUM — https://github.com/GoogleChrome/web-vitals
15. حالة أداة Mobile-Friendly الرسمية.

### الفئة 3 — بيانات العميل

16. حصص GSC API، حد الصفوف، حصة URL Inspection اليومية — https://developers.google.com/webmaster-tools/limits
17. فترة احتفاظ GSC، تأخر البيانات، حدود إخفاء الاستعلامات، أبعاد searchAppearance.
18. إمكانية تقرير Links عبر API أم تصدير يدوي فقط.
19. متطلبات OAuth verification للنطاقات الحساسة — https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification
20. إعداد GSC Bulk Export إلى BigQuery وتكاليفه — https://support.google.com/webmasters/answer/12918484
21. حصص GA4 Data API، sampling/thresholding — https://developers.google.com/analytics/devguides/reporting/data/v1/quotas
22. Bing Webmaster API: الدوال المتاحة (الروابط الواردة، بيانات Copilot/AI)، الحصص — https://learn.microsoft.com/en-us/bingwebmaster/
23. GBP API: شروط الموافقة، الحصص، الحقول — https://developers.google.com/my-business
24. خصوصية IPs في السجلات المرفوعة وتخزينها بحسب دول العملاء.
25. تقارير CDN لزحف الـAI (التوفر/الخطط).
26. Yandex Webmaster: الجدوى — https://yandex.com/dev/webmaster/

### الفئة 4 — الكلمات والأسئلة

27. Keyword Planner API: شروط الوصول، نطاقات الأحجام للحسابات منخفضة الإنفاق، شروط الطرف الثالث — https://developers.google.com/google-ads/api/docs/keyword-planning/overview
28. جودة الأحجام للعربية/اللهجات عند أي مزوّد.
29. شروط Google Trends API Alpha إن قُبلنا.
30. حالة Google Autocomplete قانونيًا (R2) واستقراره.
31. حدود Wikimedia API وسياسة User-Agent — https://api.wikimedia.org/wiki/Rate_limits · https://meta.wikimedia.org/wiki/User-Agent_policy
32. تراخيص Wikidata/Wikipedia (CC0 / CC BY-SA) — https://www.wikidata.org/wiki/Wikidata:Licensing
33. Wikipedia Pageviews API: الحدود — https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/
34. Stack Exchange API: الحصص وشروط الـattribution — https://api.stackexchange.com/docs
35. Reddit Data API: شروط الاستخدام التجاري — https://www.reddit.com/dev/api
36. تراخيص datasets من Hugging Face (TyDi QA/MKQA…) — https://huggingface.co/datasets
37. YouTube Data API: quota وسياسات التخزين/العرض — https://developers.google.com/youtube/v3 · https://developers.google.com/youtube/terms/developer-policies
38. شروط Common Crawl، دورة الزحف، تغطية العربية/الخليج — https://commoncrawl.org/terms-of-use

### الفئة 5 — SERP

39. سلوك GSC لمتوسط الموضع (تعريف رسمي).
40. لكل SERP vendor (SerpApi، Serper، SearchApi، DataForSEO وغيرهم): الحد المجاني، الاستخدام التجاري، إعادة البيع/white-label، تخزين النتائج، دعم الدول/المدن/الأجهزة، الميزات (PAA/snippet/AIO/local)، SLA — روابط 5.2.
41. شروط Google للاستخدام الآلي للبحث — https://policies.google.com/terms
42. مآل قضية Google v. SerpApi.
43. Brave Search API وMojeek API: الحد المجاني، التسعير، التخزين، الاستخدام التجاري — https://brave.com/search/api/ · https://www.mojeek.com/services/api/
44. أبعاد searchAppearance المتاحة في GSC API.

### الفئة 6 — Backlinks

45. Common Crawl Web Graph: دورة التحديث، الترخيص، التغطية — https://commoncrawl.org/web-graphs
46. Open PageRank: الحد المجاني، الاستخدام التجاري، الـattribution، مصدر البيانات — https://www.domcop.com/openpagerank/
47. تراخيص Tranco وMajestic Million — https://tranco-list.eu · https://majestic.com/reports/majestic-million
48. ترخيص بيانات Cloudflare Radar (non-commercial محتمل) — https://developers.cloudflare.com/radar/
49. Ahrefs Webmaster Tools: الشروط والحدود (توصية فقط) — https://ahrefs.com/webmaster-tools
50. صيغة ملف Disavow ومدى الحاجة له حاليًا.

### الفئة 7 — Structured Data

51. ترخيص schema.org (CC BY-SA) — https://schema.org/docs/terms.html
52. توفر API عام لـvalidator.schema.org وRich Results Test — https://validator.schema.org/ · https://search.google.com/test/rich-results
53. حصة URL Inspection API ومدى تغطية rich results — https://developers.google.com/webmaster-tools/v1/urlInspection.index/inspect
54. أهلية Google الحالية لكل نوع structured data — https://developers.google.com/search/docs/appearance/structured-data/search-gallery
55. تراخيص extruct، jsonld.js، PyLD، pySHACL، rdflib، Nu Html Checker.
56. توفر قواعد SHACL مجتمعية لـschema.org.

### الفئة 8 — GEO

57. حدود Gemini Free لكل نموذج، الاستخدام التجاري في الطبقة المجانية، حصص Rate limits — https://ai.google.dev/gemini-api/docs/rate-limits · https://ai.google.dev/gemini-api/terms
58. شروط/حدود Groq، OpenRouter، Cloudflare Workers AI، Mistral، Cohere، Hugging Face Inference، GitHub Models — روابط 8.2.
59. وجود/غياب طبقات مجانية دائمة: OpenAI، Anthropic، Perplexity، Copilot — روابط 8.3.
60. الفرق بين API وواجهة المستخدم لكل محرك.
61. تراخيص نماذج Qwen/Llama/Mistral/Gemma/Jais/ALLaM/Fanar وتوفر أوزانها، وشروط التجاري.
62. تراخيص multilingual-e5، BGE-M3، LaBSE.
63. تكلفة/توفر GPU مجاني أو منخفض الكلفة موثوق.
64. أسماء وسلوك AI crawlers الرسمية: OpenAI، Google-Extended، Perplexity، CCBot، Anthropic (رابط الصفحة).
65. فائدة llms.txt الفعلية واعتماد المحركات له.
66. سلوك referrer لتطبيقات الذكاء الاصطناعي في GA4 (فقدان referrer، نقرات AI Overviews).
67. Knowledge Graph Search API: الحصة والشروط — https://developers.google.com/knowledge-graph
68. استخدام عادل لـindex.commoncrawl.org.
69. قياس جودة نماذج العربية/اللهجات على benchmark داخلي (إجراء داخلي، ليس مرجعًا خارجيًا).

### الفئة 9 — العربية NLP

70. تراخيص كود **ونماذج/بيانات** CAMeL Tools، Farasa، PyArabic، Qalsadi، Tashaphyne، NLTK، Stanza، AraBERT/CAMeLBERT/MARBERT، fastText LID، lingua-py، ICU.
71. ترخيص NADI/MADAR (بحثي غالبًا).
72. توفر أدوات Arabizi مفتوحة.

### الفئة 10 — البنية

73. الحدود المجانية والاستخدام التجاري والإيقاف التلقائي لكل خدمة في 10.1–10.7 (Cloudflare، Vercel، Netlify، Fly.io، Render، Oracle، GCP/AWS/Azure، GitHub Actions، Supabase، Neon، D1/Turso، Upstash، Inngest، Trigger.dev، R2، B2، Resend، Brevo، SES، MailerSend، Sentry، Grafana، UptimeRobot/Better Stack، PostHog).
74. اتساق الخيارات مع stack وسياسات الأمان في P0.
75. متطلبات white-label للبريد (دومين العميل) لكل مزوّد.

### الفئة 11 — التقارير

76. تراخيص WeasyPrint، Playwright، Typst، Paged.js، pdfmake، ReportLab OSS، ECharts، Chart.js، D3، Vega-Lite، resvg، exceljs.
77. جودة تشبيك/bidi العربي في كل أداة (اختبار داخلي).
78. تراخيص الخطوط العربية (SIL OFL) — https://openfontlicense.org
79. شروط Looker Studio connector — https://developers.google.com/looker-studio

### الفئات 12–15 (المضافة)

80. جودة بيانات OSM/Overture/Foursquare للخليج وتراخيصها — روابط الفئة 12.
81. سياسة استخدام Nominatim العام/Overpass؛ شروط Google Places (التخزين/العرض/الحدود المجانية) — https://operations.osmfoundation.org/policies/nominatim/ · https://cloud.google.com/maps-platform/terms
82. RDAP لنطاقات الخليج، حدود Wayback، ترخيص webappanalyzer.
83. حدود Telegram/Slack/Discord/Teams webhooks وتغيّر واجهاتها — روابط الفئة 14.
84. تسعير WhatsApp Business وSMS — https://business.whatsapp.com/products/platform-pricing
85. مشاركة Google في IndexNow، وحالة ping للـsitemap — https://www.indexnow.org/documentation

### عام / قانوني

86. شروط Google للاستخدام الآلي ومخاطر الاعتماد على أي مزوّد SERP (مراجعة قانونية رسمية).
87. متطلبات خصوصية/نقل بيانات في السعودية/الإمارات/دول العملاء (استيراد GSC/GA4/GBP، السجلات، الـBYOK).
88. شروط المزوّدين على المشاركة بين العملاء (caching/dedup).
89. قيم `TRG-*` (قرار تجاري، ليست حقيقة خارجية).

---

_نهاية المستند._
