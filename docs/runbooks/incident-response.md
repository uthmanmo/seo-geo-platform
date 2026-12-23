# B8-ops-runbooks-incident-support-backup

> **مسودة v1 بتاريخ 2026-12-06. مقترحة، غير معتمدة، لا تُضاف للمستودع إلا بـPR وثائق (D-30، إضافة فقط).**
> **المسار المقترح في المستودع:** `docs/runbooks/incident-response.md, support.md, backup-schedule.md`
> **الغرض:** ثلاثة runbooks تشغيلية (L وM)
> **الأولوية:** 2
> **يحتاج قبل الاعتماد:** قيم D-15 وD-16 وD-17
> **لا ادعاءات امتثال ولا أرقام مخترعة. ما لا يُعرف مكتوب «قيمة مطلوبة» أو TO VERIFY.**

---

> **هذا الملف:** `docs/runbooks/incident-response.md`، جزء من المسودة المصدر B8-ops-runbooks-incident-support-backup (قُسمت إلى ملفات حسب المسارات المقترحة، إضافة فقط). الحالة: مسودة، غير معتمدة.

## حالة القيم

تنتظر D-15 (البريد)، D-16 (مخزن النسخ والمفتاح)، D-17 (المراقبة والدعم). اقتراح D-17 غير معتمد.

## incident-response

# Runbook: الحوادث (مقترح، X-19)

> **الحالة: مقترح.** يكمّل `docs/runbooks/` الموجودة (deploy, rollback, restore, rotate-secrets, staff-access...). أسماء الأشخاص وقنوات التنبيه = D-17 (غير محددة بعد).

## التصنيف

| المستوى | مثال                                       | الاستجابة                                        |
| ------- | ------------------------------------------ | ------------------------------------------------ |
| SEV1    | تسريب بيانات، اختراق، زاحف يضرب طرفًا ثالثًا | فورًا: أوقف الزاحف (env/العلم)، دوّر الأسرار، اعزل |
| SEV2    | الموقع واقف، DB لا يستجيب (readyz 503)     | خلال ساعة: rollback أو restore                   |
| SEV3    | ميزة معطلة، job عالق                       | يوم عمل                                          |

## خطوات ثابتة

1. **اكتشف وسجّل:** وقت بداية، من اكتشف، ما الأعراض (بدون بيانات شخصية في الملاحظات).
2. **احتواء:** أوقف الزاحف: `audit.enabled=false` أو إيقاف worker. للأسرار: `rotate-secrets.md`. للنشر السيئ: `rollback.md`.
3. **تشخيص:** `/api/readyz`، سجلات (الـlogger يخفي الأسرار)، `audit_log`، queue pg-boss (أخطاء كانت تُبلع: افحص يدويًا حتى يُصلَح).
4. **تعافٍ:** `restore.md` عند فقد بيانات.
5. **إبلاغ:** إخطار المتأثرين خلال مدة يحددها المالك والقانون (D-18: 72 ساعة مثلًا حسب PDPL، **غير مؤكد وغير مراجَع قانونيًا**).
6. **مراجعة بعد الحادث** خلال 5 أيام: السبب الجذري، اختبار جديد يمنع التكرار، تحديث threat-model.

## قالب ملف حادث (يُضاف ملف جديد لكل حادث في `docs/incidents/`)

```
التاريخ/الوقت: ...  المستوى: ...  الأثر: ...
الجدول الزمني: ...  السبب: ...  الإجراء: ...  اختبار منع التكرار: ...
```

## جاهزية

| المدخلات | D-17 (من يستلم التنبيه)، X-10 (مراقبة) |
| القبول | تمرين جاف: محاكاة SEV2 (إيقاف DB على staging) والتعافي خلال المدة المستهدفة، والنتيجة تُسجل |
| الاعتماديات | X-10, X-11, runbooks الموجودة |

## Current local triage boundary

The older severity windows above are examples, not commitments. For a report at the first-release boundary, record the candidate build, time, observed status and scope without copying private URLs, headers, tokens, customer identifiers or raw driver errors. Transfer account-specific follow-up via the [support runbook](support.md); do not send a notice, perform a rollback, trigger a job or restore from a backup without the separate approval and a verified target.

Liveness can remain healthy during a database outage. Readiness keeps a fixed public 503; its local event distinguishes `probe_failed` from `probe_timeout` without exposing the driver error. The worker's local queue error event likewise omits the raw error. Copy `X-Request-Id` from the readiness 503 and search the local web log for the exact `request_id`. The header contains no database details. A missing log match may mean the local sink is unavailable. Neither event proves the cause or sends an alert. A proxy, host-level outage and database timeout are separate checks.

## Local tabletop (WO-X19, synthetic only)

Run `pnpm --filter @seo-geo/web exec vitest run lib/readiness-tabletop.test.ts`. This exercises health helpers directly; it does not start the Next.js server, use a database, or send an alert. Use the sequence as a rehearsal aid, not as approval of the incident plan above.

| Stage                        | Verified signal                                                                                  | Interpretation                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Baseline                     | Liveness 200, readiness 200                                                                      | Both checks pass.                                                                      |
| Fixture database outage      | Liveness stays 200 without pinging; readiness returns a fixed, no-store 503 and logs one failure | A live process may still be unavailable to serve DB-dependent requests.                |
| Separate correlation fixture | 503 and local log share one server-generated reference; the probe error is omitted               | The runtime now returns its reference as a header, with its prior JSON body unchanged. |
| Fixture recovery             | Liveness 200, readiness 200; no new failures logged                                              | The simulated check recovers. No rollout, restart or restore was used.                 |

Still open: approved staging drill and stop/rollback criteria, who receives alerts, support channel and status page, and evidence that those routes work. This does not set a response time, promise an SLA, or authorize a staging outage.
