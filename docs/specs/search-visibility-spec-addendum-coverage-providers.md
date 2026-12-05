# (أ) مصفوفة التغطية: كل بند في `search-visibility-spec.md`

**الرموز:** ✅ **كامل مجانًا** · ◐ **جزئي** (ما يُبنى مجانًا وما يتأجل مذكور) · ⏳ **مؤجل لحد الدفع**

| البند | الحالة | ما يُبنى مجانًا | ما يتأجل ولماذا | المصادر | Trigger الترقية |
|---|---|---|---|---|---|
| **A1** Site Audit | ✅ | كل الفحوصات (1–11) + JS rendering (P2) | — (التكلفة: compute) | 1.1–1.9 | `TRG-USAGE` (compute) |
| **A2** CWV والأداء | ✅ | LCP/INP/CLS (CrUX+PSI)، lab، mobile checks داخلية | RUM خاص (P3)؛ بيانات CrUX غائبة للمواقع الصغيرة | 2.1–2.6 | `TRG-QUALITY` |
| **A3** Keyword Research | ◐ | طلب فعلي من GSC، Demand Index، intent، clustering، تطبيع عربي/لهجات، اتجاهات (إن قُبل Trends alpha)، Keyword Planner (`TO VERIFY`) | **حجم/CPC/Difficulty دقيقة** لكلمات عامة: لا مصدر مجاني شرعي | 3.1، 4.1–4.10، 9 | `TRG-QUALITY ∧ (TRG-CLIENTS ∨ TRG-MRR)` |
| **A4** Rank Tracking | ◐ | **GSC Rank Mode** (متوسط، دولة/جهاز، تاريخ، رابحون/خاسرون)، استيراد CSV | **قياس يومي دقيق لكلمات عشوائية، مدينة، جهاز، منافسون، SoV حقيقي** | 5.1، 5.6 | `TRG-CLIENTS ∨ TRG-MRR` (أول مدفوع) |
| **A5** On-page & Content | ◐ | تحليل الصفحة، Content score، محرر وتوصيات، gap مقابل **URLs منافسين يدخلها المستخدم** (يزحفها رصد) | **Top 10 تلقائي** من SERP | 1.1، 1.6، 9، 8.4 | مع A4 |
| **A6** Backlinks | ◐ | روابط الموقع من GSC/Bing (CSV/API)، anchors، جديد/مفقود بين snapshots، مؤشرات domain-level (CC Graph/OPR)، disavow candidates | **فهرس روابط شامل، gap URL-level مع المنافسين** | 6.1–6.9 | `TRG-QUALITY ∧ (TRG-CLIENTS ∨ TRG-MRR)` |
| **A7** Competitor Analysis | ◐ | مقارنة تقنية/محتوى (crawl)، مؤشرات سلطة تقريبية، تقنيات الموقع | **keyword gap، زيارات تقديرية** | 1.1، 6.4–6.6، 13 | مع A4 + backlinks |
| **A8** Local SEO | ◐ | GBP (بعد موافقة API)، NAP جزئي (OSM/Overture/يدوي)، قائمة مدن الخليج | **Local Grid** | 3.5، 12 | `TRG-CLIENTS ∨ TRG-MRR` |
| **A9** التقارير | ✅ | PDF + white-label + جدولة + GSC + GA4 | — | 3.1، 3.3، 11، 10.5 | `TRG-USAGE` |
| **B1** AI Visibility | ◐ | Gemini (طبقة مجانية، بدون بحث حي) + BYOK + Assisted Capture + **AI Referral (GA4)** + زيارات AI crawlers | ChatGPT/Perplexity/Claude/Copilot/AI Overviews **على نطاق** | 8.1–8.9 | `TRG-CLIENTS ∨ TRG-MRR` / BYOK |
| **B2** Prompt Tracking | ◐ | مكتبة prompts، versioning، اقتراحات (GSC/أسئلة)، جدولة | **حجم التشغيل** محدود بحصص المحرك المجاني | 8.1، 8.4، 4.1 | `TRG-USAGE` |
| **B3** Citation Analysis | ◐ | تحليل المصادر من العيّنات المتاحة (Assisted/BYOK)، تصنيف نوع المصدر | **مصادر Gemini مع Grounding** (غير متاح مجانًا)، وبقية المحركات | 8.1، 8.9، 5.5 | مع B1 |
| **B4** AI SoV + Sentiment | ◐ | Sentiment (نماذج مفتوحة)، SoV على العيّنات المتاحة | تمثيلية SoV تتحسن بالدفع | 8.4 | `TRG-QUALITY` |
| **B5** GEO Readiness | ✅ | crawlers، llms.txt، entities، chunkability، لا-JS | — | 8.5، 8.6، 8.10–8.12 | — |
| **B6** توصيات GEO | ✅ | توليد بنماذج مفتوحة/Gemini free (جودة متفاوتة) | — | 8.1، 8.4 | `TRG-QUALITY` |
| **B7** المزوّدون والتكلفة | ✅ | تسجيل التكلفة والسقف داخليًا | — | ب-5 | — |
| **C1** On-page AEO | ✅ | كل الفحوصات | — | 1.6، 9 | — |
| **C2** Structured Data | ✅ | فحص/توليد/تحقق (schema.org + قواعد Google) + URL Inspection للتحقق الفعلي | — | 7.1–7.5 | — |
| **C3** SERP Features | ⏳ | **GSC searchAppearance** لما يظهر به موقع العميل (`TO VERIFY`) | Featured Snippet/PAA/AI Overviews/Knowledge/Video لعامة الكلمات | 5.1، 5.8 | `TRG-CLIENTS ∨ TRG-MRR` |
| **C4** Snippet Gap | ⏳ | — | يحتاج SERP provider | — | مع C3 |
| **C5** استخراج الأسئلة | ◐ | GSC queries، Wikipedia/Wikidata، StackExchange، تنويعات بنموذج مفتوح | **PAA/Autosuggest** (R2/مدفوع) | 4.1، 4.5، 4.7 | `TRG-RISK` يحسم Autosuggest؛ PAA مع SERP |
| **C6** اقتراحات المحتوى | ✅ | إعادة صياغة + FAQ + JSON-LD | الطول المثالي (`TO VERIFY`) | 8.1، 8.4، 7 | `TRG-QUALITY` |
| **C7** Voice Readiness | ✅ | فحوصات داخلية | — | 2، 7 | — |
| **C8** E-E-A-T | ✅ | إشارات داعمة | — | 1.6، 7، 8.10 | — |
| **D1** Scores | ✅ | إطار داخلي، يستثني المكوّنات الغائبة | — | — | — |
| **D2** Dashboard | ✅ | يعرض ما تتيحه المصادر، وحالات «غير متاح» واضحة | — | 16.3 | — |
| **D3** التنبيهات | ✅ | للمقاييس المتاحة؛ قنوات: in-app/بريد/Telegram/Slack/webhook | WhatsApp/SMS | 14 | `TRG-CLIENTS ∨ TRG-MRR` |
| **D4** Benchmark | ✅ | عمل بحثي يدوي (جهد، لا تكلفة API) | — | 13 | — |
| **D5** المصادر والحصص | ✅ | إطار الحصص والقياس والتبديل | — | ب | — |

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
    providerId: string;          // 'gsc' | 'serpvendor_x' | 'gemini_free' ...
    method: string;              // 'api' | 'client_owned' | 'assisted' | 'estimate' | 'self_hosted'
    fetchedAt: string;           // ISO
    dataAsOf?: string;           // تاريخ البيانات نفسها (قد يختلف عن fetchedAt)
    freeTier: 'F0'|'F1'|'F2'|'F3'|'F4'|'paid';
    precision: 'exact'|'average'|'estimate'|'proxy';   // يظهر في الـUI
    notes?: string[];            // مثل: 'no-live-search', 'domain-level-only'
  };
  usage: { units: number; unit: string; estCostUsd?: number }; // يغذّي sv_provider_usage
  confidence?: number;           // 0..1 إن انطبق
}

// ما يدعمه المزوّد — يقرأه الـUI والـscheduler لتفعيل/تعطيل الميزات
interface Capabilities {
  [key: string]: boolean | string[] | number | 'TO_VERIFY';
}

interface Provider {
  id: string;
  category: ProviderCategory;
  capabilities(): Capabilities;
  health(): Promise<{ ok: boolean; reason?: string; quotaRemaining?: number }>;
  estimateCost(req: unknown): { units: number; unit: string; estCostUsd?: number };
}

type ProviderErrorCode =
  | 'QUOTA_EXHAUSTED' | 'RATE_LIMITED' | 'AUTH_REVOKED' | 'NOT_ENTITLED'
  | 'UNSUPPORTED_CAPABILITY' | 'UPSTREAM_ERROR' | 'TOS_BLOCKED' | 'NO_DATA';
// NO_DATA ≠ صفر: تُعرض «لا بيانات» لا قيمة (قاعدة المرجع A2/A4/A6)
```

## ب-2) الواجهات حسب الفئة

| # | الواجهة | الفئة | تطبيقات مجانية (الآن) | تطبيقات مدفوعة (لاحقًا) |
|---|---|---|---|---|
| I1 | `CrawlProvider` | 1 | `InternalCrawler` (Scrapy/Crawlee + Playwright) | `ManagedCrawler` (`TO VERIFY`) |
| I2 | `PerformanceProvider` | 2 | `PsiProvider`, `CruxProvider`, `LighthouseLocal` | `RumProvider` (`TO VERIFY`)، رفع حصة PSI |
| I3 | `OwnedDataProvider` (ينقسم: `SearchPerformanceSource`, `AnalyticsSource`, `LocalProfileSource`, `LinkSource`) | 3 | `GscSource`, `Ga4Source`, `BingWmtSource`, `GbpSource`, `CsvUploadSource` | `BigQueryExportSource` (جهة العميل) |
| I4 | `KeywordMetricsProvider` | 4 | `GscDemandProvider`, `KeywordPlannerProvider`(`TO VERIFY`), `WikiPageviewsProvider`, `DemandIndexProvider` (داخلي) | `PaidKeywordMetricsProvider` (`TO VERIFY`) |
| I5 | `QuestionSourceProvider` | 4 | `GscQuestionSource`, `WikidataSource`, `StackExchangeSource`, `LlmVariantSource` | `SerpPaaSource` (عبر I6)، `AutosuggestSource` (R2—OFF) |
| I6 | `SerpProvider` | 5 | `GscRankProvider` (capabilities محدودة), `ManualRankImport` | `VendorSerpProvider` × N (`TO VERIFY`) |
| I7 | `BacklinkProvider` | 6 | `CcGraphProvider`, `OpenPageRankProvider`, `GscLinksCsv`, `BingLinksProvider` | `VendorBacklinkProvider` (`TO VERIFY`) |
| I8 | `SchemaValidationProvider` | 7 | `InternalSchemaValidator`, `GscUrlInspection` | — |
| I9 | `LlmProvider` (للتحليل) و`AnswerEngineProvider` (لقياس المحركات) | 8 | `GeminiFree`, `SelfHostedOllama`, `ByokProvider`, `AssistedCapture` | `GeminiPaid`, `OpenAi`, `Anthropic`, `Perplexity` (`TO VERIFY`) |
| I10 | `ArabicNlpProvider` | 9 | `InternalNormalizer`, `CamelToolsProvider` | `CloudNlpProvider` (`TO VERIFY`) |
| I11 | `ReportRenderer` + `NotificationProvider` | 11، 14 | `ChromiumPdf`/`WeasyPrint`؛ `EmailProvider`, `Telegram`, `Slack`, `Webhook` | `ManagedPdf`؛ `WhatsApp`, `Sms` |
| I12 | `InfraAdapters`: `QueuePort`, `StoragePort`, `EmailPort`, `DbPort` | 10 | خدمات مجانية أو ما في P0 | نفس الخدمات بباقات أعلى |

```ts
// أهم واجهتين (باقي الواجهات بنفس النمط)

interface SerpProvider extends Provider {
  capabilities(): {
    organicRank: boolean;
    exactDailyCheck: boolean;       // GscRankProvider = false
    arbitraryKeywords: boolean;     // GscRankProvider = false (فقط استعلامات ظهرت)
    cityLevel: boolean;
    devices: ('desktop'|'mobile')[];
    features: ('featured_snippet'|'paa'|'ai_overview'|'knowledge_panel'|'video'|'images'|'local_pack')[];
    competitors: boolean;
    maxDepth: number | 'TO_VERIFY';
  };
  getRanking(req: {
    keyword: string; country: string; city?: string;
    device: 'desktop'|'mobile'; lang: 'ar'|'en'|string; depth?: number;
  }): Promise<ProviderResult<SerpSnapshot>>;
}

interface AnswerEngineProvider extends Provider {
  capabilities(): {
    engine: 'gemini'|'chatgpt'|'perplexity'|'claude'|'copilot'|'ai_overviews'|string;
    method: 'api'|'api_grounded'|'assisted'|'proxy_model';  // يُعرض في الـUI (وسم الطريقة)
    returnsCitations: boolean;
    liveSearch: boolean;            // GeminiFree = false
    deterministicControls: boolean; // temperature/seed — TO_VERIFY
    dataUsedToImproveProduct: boolean | 'TO_VERIFY'; // GeminiFree = true (✔ بالصفحة)
  };
  ask(req: { prompt: string; lang: string; country?: string; samples: number }):
    Promise<ProviderResult<AiAnswerSample[]>>;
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
  category: ProviderCategory;           // 'serp', 'llm', ...
  scope: 'global' | { orgId: string } | { projectId: string };
  mode: 'free' | 'paid' | 'hybrid';
  chain: { providerId: string; role: 'primary'|'fallback'|'shadow'; enabled: boolean }[];
  budget: { monthlyUsdCap?: number; perRunCap?: number };
}
// ترتيب التحليل: project → org → global (BYOK للعميل يطغى عندما يتوفر)

async function resolve<T>(cat, req, ctx): Promise<ProviderResult<T>> {
  for (const link of bindingFor(cat, ctx).chain.filter(l => l.enabled && l.role !== 'shadow')) {
    const p = registry.get(link.providerId);
    if (!meetsCapabilities(p, req)) continue;               // يتخطى غير القادر
    if (!quota.allow(p, req)) continue;                      // حصة/سقف
    if (breaker.isOpen(p)) continue;                         // circuit breaker
    try {
      const res = await p.exec(req);
      usage.record(p, res.usage);                            // sv_provider_usage
      provenance.save(res);                                  // sv_data_provenance
      shadowRun(cat, req, ctx);                              // مقارنة اختيارية مع shadow
      return res;
    } catch (e) { breaker.onError(p, e); /* وجّه للـfallback */ }
  }
  throw new ProviderError('NO_DATA' /* أو UNSUPPORTED_CAPABILITY */);
}
```

## ب-4) مثال Config (قابل للتعديل بدون نشر)

```yaml
providers:
  serp:
    mode: free                     # free | paid | hybrid
    chain:
      - { id: gsc_rank,     role: primary,  enabled: true }
      - { id: manual_csv,   role: fallback, enabled: true }
      - { id: serp_vendor_a, role: primary, enabled: false }   # يُفعَّل عند TRG-*
    budget: { monthly_usd_cap: 0 }
  llm_analysis:
    mode: free
    chain:
      - { id: selfhosted_oss,  role: primary,  enabled: true }
      - { id: gemini_free,     role: fallback, enabled: true,
          flags: { allow_client_confidential: false } }       # الطبقة المجانية تُستخدم لتحليل العام فقط
      - { id: gemini_paid,     role: fallback, enabled: false }
  answer_engines:
    chain:
      - { id: gemini_free_api,  engine: gemini,  enabled: true }  # بدون بحث حي
      - { id: byok_openai,      engine: chatgpt, enabled: true,  requires: client_key }
      - { id: assisted_capture, engine: any,     enabled: true }
  backlinks:
    chain:
      - { id: gsc_links_csv,  enabled: true }
      - { id: bing_links,     enabled: true }
      - { id: cc_graph,       enabled: true, precision: estimate }
      - { id: openpagerank,   enabled: true, precision: estimate }
  suggest:
    chain:
      - { id: google_autocomplete, enabled: false, legal_flag: R2 }   # OFF حتى مراجعة
switch_policy:                      # انظر 0.4 — القيم من الـOwner
  serp:    { T_clients: null, T_mrr: null, T_util_pct: null, T_util_days: null }
```

## ب-5) الجداول الجديدة (كلها `sv_`، ولا تعديل على P0)

> **تُضاف إلى** جداول المرجع (`sv_data_providers`, `sv_provider_usage`, `sv_plan_limits`, `sv_integration_connections`) — لا تتكرر.

| الجدول | الغرض |
|---|---|
| `sv_provider_bindings` | ربط (فئة × نطاق) بسلسلة المزوّدين، الوضع (free/paid/hybrid)، السقف |
| `sv_provider_capabilities` | آخر capabilities معلنة/مختبرة لكل مزوّد (تحكم الـUI) |
| `sv_provider_quota_windows` | حالة الحصص اللحظية (نافذة، مستهلك، متبقي) لقرارات `quota.allow` |
| `sv_provider_health` | سجل الصحة والـcircuit breaker وأحداث `TRG-RISK` |
| `sv_provider_policies` | معاملات `TRG-*` (`T_clients`, `T_mrr`, `T_util_pct`…) لكل فئة — قيم الـOwner |
| `sv_provider_switch_log` | كل تبديل: من/إلى، السبب (أي trigger)، من وافق، مقارنة shadow |
| `sv_source_licenses` | سجل التراخيص والشروط لكل مصدر/مكتبة/نموذج: الترخيص، نطاق الاستخدام التجاري، attribution، رابط، **تاريخ آخر تحقق**، المراجِع، مستوى المخاطرة R0–R3 |
| `sv_data_provenance` | بصمة المصدر لكل قياس: المزوّد، الطريقة، تاريخ الجلب/البيانات، الدقة، ملاحظات — لعرض الوسوم (16.3) |
| `sv_shadow_comparisons` | نتائج تشغيل مزوّدين بالتوازي لقياس الفرق قبل التبديل |
| `sv_client_credentials` | (إن لم تكفِ `sv_integration_connections`) مفاتيح BYOK مشفّرة، نطاقها، سقف استهلاكها |
| `sv_manual_imports` | سجل ملفات CSV/الـcaptures اليدوية (المصدر، المستخدم، التاريخ) |
| `sv_demand_index_configs` | صيغة وأوزان Estimated Demand Index بنسخ |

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

| المرحلة | المحتوى | يقابل (المرجع) | مصادر | معيار الإنجاز | تكلفة المزوّد |
|---|---|---|---|---|---|
| **Z0 — الأساس** | `sv_sites` + التحقق من الملكية، **Provider abstraction (ب-1…ب-4)**، جداول ب-5 الأساسية، `sv_provider_usage`/حصص، Provenance labels، سجل التراخيص، قرار البنية (10) متسق مع P0 | S0 | 10، 16 | أي مزوّد وهمي يمكن تبديله بالـconfig؛ كل رقم يحمل وسم مصدره | صفر |
| **Z1 — Client-Owned** | OAuth + GSC (Performance + Sitemaps + URL Inspection) + GA4 + Bing WMT، **GSC Rank Mode** (A4)، استخراج طلب فعلي (A3)، استيراد CSV | S1 (جزء) | 3، 5.1، 5.6 | مشروع متحقق يعرض ترتيب GSC وتاريخه وكلمات رابحة/خاسرة | صفر |
| **Z2 — Audit + Performance** | A1 (فحوصات P1)، A2 (PSI + CrUX)، Core rules engine، Site health score | S1 | 1، 2 | Crawl run كامل مع issues قابلة للتصدير؛ CWV بحالة «لا بيانات» عند الغياب | compute فقط |
| **Z3 — AEO + Readiness** | C1، C2 (فحص/توليد + URL Inspection)، B5 (crawlers/llms.txt/entities)، C7، C8 | S3 (جزئي) + S4 (B5) | 1، 7، 8.5–8.6، 8.10 | تقرير جاهزية AEO/GEO لموقع حقيقي بدون أي مزوّد مدفوع | صفر |
| **Z4 — تقارير وتنبيهات** | A9 (PDF عربي مُختبَر + جدولة + GSC/GA4)، D1 (SEO/AEO scores)، D2 (Dashboard)، D3 (in-app + بريد + Telegram/Slack) | S2 | 11، 10.5، 14 | PDF عربي سليم؛ تنبيه خسارة ترتيب (من GSC) يعمل بلا ضجيج | بريد مجاني |
| **Z5 — GEO صفري** | B2 (مكتبة/versioning/اقتراحات)، **AI Referral (GA4)**، Gemini Free (مع الوسوم والقيود)، Assisted Capture، BYOK (إن توافر)، B4 (sentiment بنموذج مفتوح)، B6 | S4 | 8.1، 8.4، 8.7، 8.9، 16.1 | Dashboard GEO يعرض بوضوح الطريقة والدقة والمحركات المغطاة/غير المغطاة | صفر (حصص) |
| **Z6 — عمق المحتوى والعربية** | A5 (على URLs يدخلها المستخدم)، A3 (Demand Index + intent + clustering + تطبيع/لهجات)، C5 (مصادر شرعية)، C6 | S5 | 4، 9، 8.4 | فهرس كلمات عربية مطبّع؛ clusters؛ اقتراحات FAQ/JSON-LD | صفر / compute |
| **Z7 — روابط ومنافسون (مجانًا ما أمكن)** | A6 (GSC/Bing + CC Graph + OPR + snapshots)، A7 (تقني/سلطة تقريبية)، D4 (Benchmark يدوي) | S6 (جزئي) | 6، 13 | بروفايل روابط تقريبي موسوم؛ بدون وعد بالشمول | compute |
| **Z8 — Local (الجزء المجاني)** | GBP (إن وُفق عليه) + NAP جزئي + مدن الخليج | S7 (جزء) | 3.5، 12 | قائمة فروع + تعارضات NAP | صفر |
| **بعد دخل** | SERP provider ← A4 الدقيق/A5 Top10/A7 gap/C3/C4/C5(PAA)/B1(AIO) | S1/S3 المؤجل | 5.2 | تبديل بالـconfig، shadow run | مدفوع |
| | LLM مدفوع (Gemini Paid / محركات أخرى) | S4 المتوسع | 8.1، 8.3 | — | مدفوع |
| | Backlinks provider | S6 | 6 | — | مدفوع |
| | Local Grid | S7 | 12 | — | مدفوع |

**قرارات مبكرة قبل Z0:** (١) تأكيد stack الـP0 لاختيار infra (10)، (٢) **مراجعة قانونية** لبنود R1/R2 (Keyword Planner، Autosuggest، Reddit، Cloudflare Radar، تراخيص Farasa/CAMeL data، شروط Gemini Free)، (٣) **التقدم لطلب Google Trends API Alpha** و**طلب وصول GBP API** و**OAuth verification لـGSC/GA4** (لأن لها زمن موافقة غير مضمون)، (٤) تحديد قيم `TRG-*` مع الـOwner.

**ما نعد به العميل في النسخة المجانية (صياغة تسويقية آمنة):** «تحليل تقني كامل، أداء، AEO/Schema، جاهزية GEO، تقارير عربية، ترتيب من Search Console، قياس زيارات الذكاء الاصطناعي، وتتبع GEO محدود بالحصص». **لا نعد بـ:** ترتيب يومي دقيق لأي كلمة، أحجام بحث دقيقة، فهرس روابط شامل، تغطية كل محركات الـAI.

---

# (د) قائمة كل `TO VERIFY`

> كل بند يُحقَّق من الرابط الرسمي، ويُسجَّل: **القيمة، النص المقتبس عن الشرط، التاريخ، المحقِّق** في `sv_source_licenses`. لا يُعتمد أي بند في تسعير أو تسويق أو وعد للعميل قبل إغلاقه.

## د-1) بنود تم الاطلاع عليها (2026-12-04) وتحتاج مراجعة دورية
| # | الحقيقة | الرابط |
|---|---|---|
| 1 | Custom Search JSON API مغلق للجدد، إيقاف 2027-01-01 | https://developers.google.com/custom-search/v1/overview |
| 2 | Bing Search APIs أُوقفت 2025-08-11 | https://learn.microsoft.com/en-us/lifecycle/announcements/bing-search-api-retirement |
| 3 | Google Trends API Alpha لمختبرين محدودين | https://developers.google.com/search/apis/trends |
| 4 | Gemini Free: المحتوى يُستخدم لتحسين المنتجات؛ Search Grounding غير متاح في الطبقة المجانية للنماذج المعروضة | https://ai.google.dev/gemini-api/docs/pricing |
| 5 | Google v. SerpApi: دعوى (ديسمبر 2025)، تقارير رفض DMCA (يوليو 2026)، شكوى معدّلة (أغسطس 2026) — **الوضع غير محسوم** | https://blog.google/innovation-and-ai/technology/safety-security/serpapi-lawsuit/ · https://www.searchenginejournal.com/court-dismisses-googles-dmca-claims-against-serpapi/583033/ |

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

*نهاية المستند.*

الملف وصلك كـtext. احفظ المحتوى كما هو بالظبط باسم search-visibility-spec.md (امتداد .md)، من غير أي تعديل في النص.

اريد اضافة هذا للمشروع ، للتنفيذ 
ماذا تقترح
