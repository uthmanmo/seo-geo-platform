# Support runbook

## Current scope

Support is by email only, with replies during business days and no fixed response time. The actual support address and staffed business days are not configured here. Do not publish or use a placeholder address. The historical one-business-day SLA proposal below is not the operating policy. No support inbox, outbound message, or service commitment is created by this runbook.

This first-release guide covers sign-in, site ownership, one manual audit, and viewing its result. Check the current build and approval boundary in the [first-audit evidence record](first-audit-evidence.md). Staff membership alone does not authorize reading someone else's workspace or acting on their account. See [staff access](staff-access.md).

## Internal triage, without account changes

| Report                                | Safe first step                                                                                                                                                                                  | Do not infer or do                                                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Cannot sign in                        | Ask for the screen, approximate time and whether the usual recovery flow was attempted. Keep the response neutral about account existence.                                                       | Do not ask for a password, session cookie, verification code or reset link. Do not reset the account on a support email alone.        |
| Ownership still pending               | Ask which ownership method and visible outcome the customer sees. Use only the instructions for their current challenge; do not collect its token as a support attachment.                       | Do not mark a site verified or publish proof on the customer's behalf.                                                                |
| Audit failed or result is missing     | Collect the result status and approximate time. In an already authorized view, distinguish a missing result from a failed run and confirm any credit outcome against the ledger before replying. | Do not promise a retry, return of credits or refund until the actual state and authority are clear.                                   |
| Multiple reports or readiness failure | Use the [incident runbook](incident-response.md); record time, scope and a sanitized status.                                                                                                     | A failing readiness probe is not proof of a particular outage cause, and a live process is not proof that DB-dependent requests work. |

Dry-review examples: for a fictional sign-in issue, triage can continue without asking for secrets or confirming account existence. For a fictional failed audit with no ledger evidence, the credit outcome remains unverified and no rerun is started. These examples are not a staffed exercise or a test of delivery.

## Historical source draft, retained for reference

# B8-ops-runbooks-incident-support-backup

> **مسودة v1 بتاريخ 2026-12-06. مقترحة، غير معتمدة، لا تُضاف للمستودع إلا بـPR وثائق (D-30، إضافة فقط).**
> **المسار المقترح في المستودع:** `docs/runbooks/incident-response.md, support.md, backup-schedule.md`
> **الغرض:** ثلاثة runbooks تشغيلية (L وM)
> **الأولوية:** 2
> **يحتاج قبل الاعتماد:** قيم D-15 وD-16 وD-17
> **لا ادعاءات امتثال ولا أرقام مخترعة. ما لا يُعرف مكتوب «قيمة مطلوبة» أو TO VERIFY.**

---

> **هذا الملف:** `docs/runbooks/support.md`، جزء من المسودة المصدر B8-ops-runbooks-incident-support-backup (قُسمت إلى ملفات حسب المسارات المقترحة، إضافة فقط). الحالة: مسودة، غير معتمدة.

## حالة القيم

تنتظر D-15 (البريد)، D-16 (مخزن النسخ والمفتاح)، D-17 (المراقبة والدعم). اقتراح D-17 غير معتمد.

## support

# Runbook: الدعم (مقترح)

> **الحالة: مقترح.** القناة وساعات العمل = D-17 (#28). غير محدد حاليًا.

## القنوات والالتزام

- قناة واحدة في Beta (بريد مخصص `support@`، يحتاج D-15 للدومين/البريد).
- SLA مقترح لـBeta: رد أول خلال يوم عمل (قرار المالك).

## تصنيف الطلبات

| النوع            | الإجراء                                                       |
| ---------------- | ------------------------------------------------------------- |
| لا أستطيع الدخول | تحقق من email_tokens؛ لا تكشف إن كان البريد مسجلًا (نفس الرد)  |
| موقعي لا يتحقق   | اطلب فحص رمز التحقق؛ TTL 72 ساعة؛ أعد الإصدار                 |
| التدقيق فشل      | راجع حالة run وسببه؛ الاعتماد المحجوز يتحرر تلقائيًا (ADR-015) |
| طلب حذف حساب     | حسب ADR-014 بعد قرار D-04؛ لا حذف يدوي                        |
| استرداد          | قرار المالك فقط؛ `refund` في ledger بسبب مكتوب                |

## صلاحيات الموظف

عبر `/admin` (بوابة staff، 404 لغير الموظف). لا انتحال هوية قبل بناء جلسة مراجَعة (غير مبنية؛ خارج نطاق threat-model).

## قواعد

لا تطلب كلمة مرور أو رمز جلسة أبدًا. لا لقطات شاشة فيها بيانات عميل في قنوات غير مأمونة. كل تدخل بصلاحية موظف يظهر في `audit_log`.

## جاهزية

| المدخلات | D-17, D-15 |
| القبول | قالب ردود جاهز لكل نوع + تمرين على حالتين |
| الاعتماديات | X-04 (صفحة اتصال) |
