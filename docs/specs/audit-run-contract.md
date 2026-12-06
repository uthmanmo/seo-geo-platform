# A2-audit-run-contract

> **مسودة v1 بتاريخ 2026-12-06. مقترحة، غير معتمدة، لا تُضاف للمستودع إلا بـPR وثائق (D-30، إضافة فقط).**
> **المسار المقترح في المستودع:** `docs/specs/audit-run-contract.md`
> **الغرض:** عقد إنشاء وقراءة وإلغاء audit run متوافق مع migration 0018 (مجال D، P1-01)
> **الأولوية:** 1 (قبل P1)
> **يحتاج قبل الاعتماد:** موافقة المالك على D-05 (القيمتان) قبل أي تنفيذ
> **لا ادعاءات امتثال ولا أرقام مخترعة. ما لا يُعرف مكتوب «قيمة مطلوبة» أو TO VERIFY.**

---

## الحقائق من المستودع (قراءة)

- الجدول `sv_audit_runs`: الحالات `queued/running/completed/failed/canceled`، وقيود started_at وfinished_at (migration 0018).
- لا يوجد في التطبيق إنشاء run ولا إرسال job (N13، تحقق agent البناء على main 3148d75).
- قرارات معتمدة: `/api/v1` مع `Idempotency-Key` (D-09)؛ الإلغاء بالحالة `canceled` مع `cancel_requested_at` (ADR-015-v3).
- D-05: الدفع بالصفحات الممسوحة فقط عند الإلغاء (القاعدة معتمدة، القيمتان اقتراح في decisions-register-v4).

## مسودة OpenAPI المقترحة (من `api/openapi-proposed-audit-v1.yaml`)

```yaml
# PROPOSED (مقترح، غير موجود في الكود): عقد /api/v1 لشريحة التدقيق. يقرر D-09 هل يُبنى الآن أم Server Actions.
# يعتمد على الخدمات الموجودة في apps/web/lib/sites-service.ts:
#  listWorkspaceSites, getWorkspaceSite, addSite, archiveWorkspaceSite, startSiteCheck, runSiteCheck, getSiteAudit
# حدود: FINDINGS_CAP 5000، SAMPLE_URLS 3، VERIFICATION_TTL 72h. Rate limits (لكل مستخدم): siteChange 30/600s، siteCheck 15/600s.
openapi: 3.1.0
info: {title: Rasad API v1 (proposed), version: "0.1.0-proposed"}
servers: [{url: /api/v1}]
paths:
  /workspaces/{wid}/sites:
    get: {summary: List sites (viewer), responses: {"200": {description: Site[]}}}
    post:
      summary: Add site (member role per addSite)
      parameters: [{name: Idempotency-Key, in: header, required: true, schema: {type: string, pattern: '^[A-Za-z0-9:_.-]{1,190}$'}}]
      responses: {"201": {description: Site}, "409": {description: duplicate}, "422": {description: invalid}, "403": {description: forbidden}, "429": {description: siteChange}}
  /workspaces/{wid}/sites/{sid}:
    get: {responses: {"200": {description: Site}, "404": {description: not found or not member}}}
    delete: {summary: "Archive only (C16), returns 202; no row deleted", responses: {"202": {description: archived}}}
  /workspaces/{wid}/sites/{sid}/verification:
    post: {summary: Start/refresh verification (startSiteCheck), responses: {"202": {description: pending, expires 72h}, "429": {description: siteCheck}}}
  /workspaces/{wid}/sites/{sid}/audit-runs:
    post:
      summary: Create audit run (reserve credits, enqueue search.audit-run). Needs ADR-012 and ADR-015.
      parameters: [{name: Idempotency-Key, in: header, required: true, schema: {type: string}}]
      responses: {"202": {description: AuditRun queued}, "402": {description: insufficient credits}, "403": {description: site not verified}, "409": {description: run already active}, "503": {description: crawl disabled}}
    get: {summary: List runs (newest first), responses: {"200": {description: AuditRun[]}}}
  /workspaces/{wid}/sites/{sid}/audit-runs/{rid}:
    get: {responses: {"200": {description: AuditRun}}}
  /workspaces/{wid}/sites/{sid}/audit-runs/{rid}/cancel:
    post: {summary: Cancel (ADR-015), responses: {"202": {description: canceling}, "409": {description: already finished}}}
  /workspaces/{wid}/sites/{sid}/audit:
    get: {summary: Latest completed audit report (getSiteAudit), responses: {"200": {description: "{site, run, report, total, truncated}"}}}
components:
  schemas:
    AuditRun:
      type: object
      properties:
        id: {type: string}
        status: {enum: [queued, running, completed, failed, canceling, canceled]}   # canceling/canceled proposed; check enum in migration
        pages_crawled: {type: integer}
        started_at: {type: string, format: date-time}
        finished_at: {type: [string, "null"], format: date-time}
  errors: "Use packages/core ErrorEnvelope {error:{code,message_key,message,request_id,details?}} for all /api/v1 errors"
```

## اختبارات contract المطلوبة (قائمة، غير مكتوبة)

- نفس Idempotency-Key مرتين ينتج run واحد وخصم واحد.
- مستخدم من مساحة أخرى لا يرى الـrun (RLS).
- إلغاء run في كل حالة (queued/running/completed).
- موقع غير موثّق يُرفض (migration 0018 trigger + allowlist D-08).
- تطابق الغلاف الخطأ مع غلاف الأخطاء الحالي.
