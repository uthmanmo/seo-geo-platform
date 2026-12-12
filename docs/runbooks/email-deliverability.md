# B13-email-deliverability

> **مسودة v1 بتاريخ 2026-12-06. مقترحة، غير معتمدة، لا تُضاف للمستودع إلا بـPR وثائق (D-30، إضافة فقط).**
> **المسار المقترح في المستودع:** `docs/runbooks/email-deliverability.md`
> **الغرض:** SPF وDKIM وDMARC وunsubscribe وbounce (P)
> **الأولوية:** 2
> **يحتاج قبل الاعتماد:** D-14 وD-15
> **لا ادعاءات امتثال ولا أرقام مخترعة. ما لا يُعرف مكتوب «قيمة مطلوبة» أو TO VERIFY.**

---

## الموجود

`runbooks/email-authentication.md` وemail-setup.md في المستودع، وSmtpEmailProvider وقوالب ar/en. لم أعد قراءتها في هذه المسودة، فالملف يكمل ما ينقص فقط.

## الناقص (اقتراح)

- unsubscribe: رابط موقّع في كل رسالة غير معاملاتية، وجدول `email_suppressions` (جدول جديد، فقط عند الشريحة التي تحتاجه، قاعدة N11).
- bounce/complaint: استقبال من المزوّد ثم إضافة للـsuppression؛ يعتمد على المزوّد (D-15، غير مختار).
- DMARC: يبدأ `p=none` ثم يشدَّد؛ القيم تنتظر الدومين (D-14).
- اختبار: إرسال لعناوين اختبار، ومراجعة الرؤوس.

## Offline win-back suppression fixture

The fixture renders only with one matching synthetic recipient and current consent revision that explicitly opts in. It rejects opt-out, unknown consent, stale or ambiguous evidence, and another recipient. It does not validate the existing placeholder unsubscribe URL, decide suppression for transactional mail, create a consent store or invoke mail delivery. Before any live send, review consent again at the delivery boundary, establish signed unsubscribe and replay rules, verify provider/domain settings and get separate authorization for a real send.
