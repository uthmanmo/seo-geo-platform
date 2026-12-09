# A3-adr-012-and-015-for-repo

> **مسودة v1 بتاريخ 2026-12-06. مقترحة، غير معتمدة، لا تُضاف للمستودع إلا بـPR وثائق (D-30، إضافة فقط).**
> **المسار المقترح في المستودع:** `docs/adr/ADR-012-crawl-activation.md و docs/adr/ADR-015-run-cancellation-credits.md`
> **الغرض:** نقل مسودتي ADR-012 وADR-015 للمستودع بعد الاعتماد (مجال C)
> **الأولوية:** 1 (قبل P1)
> **يحتاج قبل الاعتماد:** تسجيل الاعتماد صراحة قبل تغيير الحالة إلى ACCEPTED
> **لا ادعاءات امتثال ولا أرقام مخترعة. ما لا يُعرف مكتوب «قيمة مطلوبة» أو TO VERIFY.**

---

> **هذا الملف:** `docs/adr/ADR-015-run-cancellation-credits.md`، جزء من المسودة المصدر A3-adr-012-and-015-for-repo (قُسمت إلى ملفات حسب المسارات المقترحة، إضافة فقط). الحالة: مسودة، غير معتمدة.

## ADR-015 (v3)

# ADR-015 (v3): إلغاء run وسياسة الاعتمادات (حجز، تحرير، استرداد)

> **الحالة: Proposed.** أرقام الاعتمادات (كم يُحجز لكل run) قرار المالك D-05 (C20). مسار مقترح: `docs/adr/ADR-015-run-cancellation-credits.md`.

> **تصحيح N13 (2026-12-06، تحقق agent البناء على origin/main 3148d75):** لا يوجد إنشاء run ولا إرسال job في التطبيق. الموجود: `sv_audit_runs/findings` (migration 0018)، القراءة (`sv-audit-read.ts` وصفحة التدقيق)، المستهلك في worker (`sv-audit-sink`, `audit-job` بـ`AUDIT_CRAWL_ENABLED=false`, `audit-runner`, `audit-wiring`, الطوابير). الناقص: أي INSERT في `sv_audit_runs` خارج الاختبارات، أي إرسال لـ`AUDIT_QUEUE`، reaper/إلغاء/مصالحة، وفحص الخطة/الاعتماد/allowlist. إذن «منفّذ ومثبت» في WO-P1-01A/B/C خطأ، وهي خطط وليست كودًا. هذه نسخة v2 جديدة تحل محل الأولى (الأولى باقية بدون حذف).

## السياق (من الكود)

`packages/credits/src/ledger.ts`: `reserve(ws,{amount,key,expiresInMinutes})`، `commit(ws,reservationId,actual,key)` (الفرق يُحرر تلقائيًا بـ`key#release`)، `release(ws,reservationId,key)`، `expire`/`expireStale` (cron كل 5 دقائق)، `refund(ws,reservationId,amount,key)` (فقط بعد commit، ولا يتجاوز المخصوم). حالات الحجز: held, committed, released, expired. مفتاح idempotency بالنمط `^[A-Za-z0-9:_.-]{1,190}$`. لا يوجد حاليًا ربط بين run التدقيق والاعتمادات، ولا يوجد إنشاء run أصلًا (مؤكد N13)، فهذا القرار يصمم الـrun من أوله وليس تعديلًا على موجود (T07 يطلب الحجز وأوامر P1 تستبعده: C20).

> **تصحيح v3 (من migration 0018 وbacklog):** جدول `sv_audit_runs` فيه `status` بقيم `queued, running, completed, failed, canceled` (واحد `l`، كما الـDB)، وقيد: أي حالة غير queued/canceled تحتاج `started_at`، والنهايات (completed/failed/canceled) تحتاج `finished_at`. لا توجد حالة `canceling`، فتُحذف من هذا الـADR: الإلغاء أثناء التشغيل = ضبط `cancel_requested_at` (عمود جديد بـmigration إضافية) والعامل يفحصه عند حدود الصفحات ثم ينهي الـrun `canceled` مع `finished_at` والـcommit بالمفحوص. backlog يكتب `cancelled`؛ المعتمد `canceled`.

## القرار المقترح

| الحالة                                | الإجراء على الاعتماد                                                                                              |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| إنشاء run                             | `reserve` بمفتاح `run:<runId>:reserve` داخل نفس معاملة إنشاء الـrun (أو قبلها مع تعويض). فشل الحجز = لا run.      |
| اكتمال ناجح                           | `commit(actual)` بمفتاح `run:<runId>:commit`، actual = صفحات فعلية × سعر الصفحة (config).                         |
| فشل أو انتهاء مهلة أو reaper          | `release` بمفتاح `run:<runId>:release` (كامل المبلغ).                                                             |
| إلغاء من المستخدم قبل البدء (queued)  | `release` كامل.                                                                                                   |
| إلغاء أثناء التشغيل (running)         | يُوقف المعالج عند أقرب نقطة آمنة، ثم `commit(actual = ما تم فحصه)` والباقي يُحرر تلقائيًا. المستخدم يدفع فقط ما فُحص. |
| إلغاء بعد الاكتمال                    | غير ممكن (409).                                                                                                   |
| خطأ من طرفنا بعد commit (نتائج فاسدة) | `refund` يدوي من موظف بسبب مكتوب في `audit_log`، لا تلقائي.                                                       |

قواعد إضافية:

- الإلغاء قبل البدء: `queued` ← `canceled` مباشرة. أثناء التشغيل: `cancel_requested_at` ثم `canceled` من العامل (لا قيم حالة جديدة).
- كل خطوة idempotent بمفتاح مشتق من runId، فإعادة المحاولة آمنة.
- التحرير بعد انتهاء الحجز (expired) لا يحدث مرتين: `release` على حجز غير held يرمي `reservation_not_held` ويُعتبر نجاحًا في الـreaper.
- Closed Beta مجاني: القيم تُسجل (ledger) بأسعار صفرية أو منحة اعتماد، للتأكد أن المسار يعمل قبل البيع.

## أسئلة للمالك (D-05)

سعر الصفحة بالاعتماد، رصيد منحة Beta، هل الإلغاء أثناء التشغيل يدفع المفحوص فقط (المقترح) أم لا يدفع.

## جاهزية للبرمجة

| البند       | القيمة                                                                                                                                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| المدخلات    | D-05؛ **P1-01A غير مبنية**: إنشاء run + producer يُبنيان ضمن نفس العمل (أو قبله)، والحجز داخل معاملة الإنشاء                                                                                                                                            |
| المخرجات    | `cancelAuditRun`، ربط reserve/commit/release بدورة run، عمود `cancel_requested_at`، اختبارات                                                                                                                                                           |
| القبول      | G: run queued → W: إلغاء → T: حالة canceled و`finished_at` معبأ (قيد 0018) وحجز released. G: run running → W: إلغاء → T: commit بالمفحوص فقط. G: reaper لـrun معلق → T: release مرة واحدة. G: نفس طلب الإلغاء مرتين → T: نفس النتيجة، قيد ledger واحد. |
| الاختبارات  | DB حقيقي، تزامن (إلغاء مع اكتمال)، فشل منتصف المعاملة                                                                                                                                                                                                  |
| الاعتماديات | P1-01A..D، `packages/credits`                                                                                                                                                                                                                          |

## Addendum 2026-12-09: manual AI checks follow this reserve, commit, release pattern

Manual AI checks (ADR-016) use the same keys and flow as this ADR: `check:<id>:reserve`, `:commit`, `:release`. A repeated request does not call the engine again. Partial results are charged in proportion (rounded up), no result is released in full. Scheduled AI tracking does not use credits (owner decision 2026-12-09 12:10); it uses the quota log in `ai_tracking_runs`.
