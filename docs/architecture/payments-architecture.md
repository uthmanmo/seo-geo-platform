# Payments Architecture (billing-ready design) — Rasad
Draft 2026-12-03. **No prices, fees, tax rates or thresholds are stated; all are config values decided later.** Provider capabilities are TO VERIFY. Credits accounting (how purchases become credits, balance math) is **ADR-005's responsibility and not defined here**; this document stops at emitting a domain event `payment.succeeded` / `refund.succeeded` that the credits service consumes per ADR-005.
Phase: billing ships after P1 validation (exact phase per Blueprint). P0 builds nothing here except keeping the data model and UI placeholders compatible.

## 1. Goals
Subscriptions (monthly/annual), one-off top-ups, invoices/receipts compliant per region (ZATCA e-invoicing KSA TO VERIFY), local payment methods (mada, Apple Pay, STC Pay, KNET… TO VERIFY by provider), multi-currency price catalog, cancel anytime (2 clicks), proration rules (TO DECIDE), dunning, refunds, reconciliation, zero card data on our systems.

## 2. Provider abstraction
```ts
interface PaymentProvider {
  id: 'stripe'|'moyasar'|'tap'|'paddle'|string;
  createCheckout(input: { workspaceId; priceId; currency; successUrl; cancelUrl; customerRef?; idempotencyKey }): Promise<{ checkoutUrl; providerSessionId }>;
  createCustomerPortal?(input): Promise<{ url }>;
  cancelSubscription(input: { providerSubId; atPeriodEnd: boolean; idempotencyKey }): Promise<void>;
  refund(input: { providerPaymentId; amountMinor: bigint; currency; reason; idempotencyKey }): Promise<{ providerRefundId }>;
  verifyWebhook(rawBody: Buffer, headers: Headers): ProviderEvent; // throws on bad signature
  fetchPayment(id): Promise<ProviderPayment>; // for reconciliation
}
```
Two modes: (a) **Merchant-of-record** (provider sells to the customer, handles tax/invoices — TO VERIFY GCC coverage/local methods) or (b) **Direct PSP** (we are merchant; we issue invoices incl. ZATCA). Decision depends on legal entity (KSA vs elsewhere) — ADR-D09.

## 3. Data model (draft; migration only in the billing phase)
```
billing_customer (id, workspace_id uniq, provider, provider_customer_id, billing_email, legal_name, tax_id, country, address_json, created_at)
price (id, product_key, interval[month|year|one_time], currency char(3), amount_minor bigint, active, provider_price_id, valid_from, valid_to)   -- values from config, none in docs
subscription (id, workspace_id, provider, provider_sub_id uniq, price_id, status[trialing|active|past_due|canceled|incomplete], current_period_start, current_period_end, cancel_at_period_end, created_at, updated_at)
payment (id, workspace_id, provider, provider_payment_id uniq, amount_minor bigint, currency, status, method_type, created_at)
refund (id, payment_id, provider_refund_id uniq, amount_minor, currency, reason, actor_user_id, created_at)
invoice (id, workspace_id, number uniq per series, issue_date, currency, subtotal_minor, tax_minor, total_minor, tax_breakdown_json, seller_snapshot_json, buyer_snapshot_json, zatca_status, zatca_uuid, qr_payload, pdf_object_key, provider_invoice_id?)
webhook_event (id, provider, provider_event_id, type, received_at, processed_at, status, payload_hash)  UNIQUE(provider, provider_event_id)
entitlement (workspace_id, feature_key, limit_value, source[plan|override], valid_until)   -- plan limits (sites, members…) from config
```
Rules: money = `bigint` minor units + currency; currency exponent from ISO 4217 table (KWD/BHD/OMR 3 decimals — TO VERIFY); invoices immutable once issued (corrections via credit notes); all tables tenant-scoped per ADR-004 except `price`, `webhook_event` (system).

## 4. Flows
**Checkout:** UI plan card → `POST /billing/checkout {priceId}` (server looks up price; never trusts client amount) → provider hosted checkout URL → redirect → success page shows "Processing…" until webhook confirms (no optimistic activation) → `subscription.active` → entitlements updated → event to credits service (ADR-005) if plan includes credits.
**Webhooks:** `POST /webhooks/{provider}` raw body → verify signature + timestamp → insert `webhook_event` (unique constraint dedupes) → enqueue job → 2xx. Job processes in order per subscription (lock by provider_sub_id via advisory lock — validated in T0.2) → updates state machine → emits domain events.
**Subscription state machine:** incomplete → active → past_due → (recovered) active | canceled; trialing → active | canceled. Illegal transitions logged + alerted, not applied.
**Dunning:** provider retries (TO VERIFY config) + our emails (payment failed, card expiring) + grace period (TO DECIDE) → downgrade entitlements, never delete data.
**Cancel:** Settings → Billing → Cancel → one confirm dialog (no confirmshaming) → `cancel_at_period_end=true` → email confirmation. Resume possible until period end.
**Refunds:** staff-only with reason; idempotency key; webhook confirms; event to credits service per ADR-005.
**Top-ups:** one-time price → checkout → webhook → event (credits handled by ADR-005).
**Renewal reminders:** before annual renewals as required by consumer law in some regions (timing TO VERIFY).

## 5. Tax & invoicing (TO VERIFY with accountant)
- KSA: VAT; **ZATCA e-invoicing (FATOORA)** Phase 1 (generation) / Phase 2 (integration) obligations depend on taxpayer status and waves — TO VERIFY; simplified vs standard tax invoices (B2C vs B2B), QR code TLV payload, XML UBL format, cryptographic stamp, invoice counter & previous-hash chain (TO VERIFY current spec). Option: use a ZATCA-certified e-invoicing solution provider instead of building (TO DECIDE).
- UAE VAT, other GCC VAT regimes; EU VAT OSS for B2C digital services; reverse charge B2B with tax ID validation (VIES) — all TO VERIFY. Merchant-of-record removes most of this (mode a).
- Invoice numbering: gapless sequential series per legal entity (requirement TO VERIFY per country) → generated in a serialized transaction.
- Bilingual invoices AR/EN where required (KSA requires Arabic — TO VERIFY).

## 6. Reconciliation & reporting
Daily job: pull provider payments/refunds/payouts for previous day → compare with `payment`/`refund` → mismatches to admin queue + alert. Monthly export (CSV) for accounting. Revenue metrics (MRR etc.) computed from subscription table — definitions in value-add-differentiation.md §6.

## 7. Security (see security-architecture.md §9)
Hosted checkout only (PCI SAQ-A target, TO VERIFY), signature-verified webhooks, idempotency everywhere, restricted provider keys in secret manager, amounts server-side, audit log on staff actions, no card data/PAN in logs, test-mode keys only in non-prod, webhook endpoint rate-limited and size-capped.

## 8. UI placeholders (billing-ready, no prices)
Settings → Billing: current plan card (name, renews/ends on, entitlements), payment method (masked, from provider), invoices table (download PDF), billing details (legal name, tax ID, address), Cancel/Resume. Pricing page reads the same price catalog. Strings in catalog under `billing.*`.

## 9. Tests (when built)
Signature verification (valid, invalid, expired timestamp, replay), duplicate events, out-of-order events, state-machine transitions table test, currency exponent rounding (no floats), idempotent refund, reconciliation mismatch detection, invoice numbering under concurrency, ZATCA QR payload unit tests against official samples (TO VERIFY availability).

---
## 10. Saudi Arabia legal entity (decision 2026-12-03) — all items TO VERIFY with a KSA accountant/lawyer and providers
- **Model:** direct PSP (we are the merchant of record ourselves) for KSA customers; merchant-of-record service kept as an **option** for non-KSA global sales tax later.
- **Provider shortlist (evaluate in ADR-D09):** Moyasar (KSA; mada, Apple Pay, STC Pay, cards — TO VERIFY), Tap Payments (GCC; mada/KNET/Apple Pay — TO VERIFY), HyperPay (KSA/MENA — TO VERIFY), Stripe (availability for KSA-registered entities — TO VERIFY), Checkout.com (TO VERIFY). Criteria: SAMA licensing status of the provider (TO VERIFY), hosted checkout/tokenization (keeps PCI scope minimal), recurring billing support for mada (TO VERIFY — mada recurring support varies), webhooks with signatures, refunds API, settlement in SAR, multi-currency, sandbox, Arabic checkout UI, fees (to compare, not stated here).
- **Methods first:** mada, Apple Pay, STC Pay, Visa/Mastercard; BNPL (Tabby/Tamara) later if eligible.
- **Prerequisites (company):** Commercial Registration (CR) via Ministry of Commerce (TO VERIFY current portal), VAT registration with ZATCA if above threshold or voluntarily (threshold TO VERIFY), bank account in SAR, provider KYB.
- **ZATCA e-invoicing (Fatoora):** Phase 1 "Generation" (electronic invoices with required fields + QR for simplified invoices) and Phase 2 "Integration" (XML UBL 2.1, cryptographic stamp, clearance for B2B standard invoices / reporting for B2C simplified invoices, onboarding of the EGS unit via the Fatoora portal, waves by revenue thresholds) — **all TO VERIFY at zatca.gov.sa**. Options: build Phase-2 integration in-house (`packages/billing/zatca`) or use a ZATCA-qualified e-invoicing solution provider (TO DECIDE; list on ZATCA site TO VERIFY).
- **Invoice content (TO VERIFY):** Arabic mandatory (bilingual AR/EN allowed), seller VAT number, invoice UUID, ICV counter, previous invoice hash (PIH), QR (TLV base64), issue date/time, line items with VAT category/rate, totals in SAR; credit/debit notes for corrections.
- **VAT:** rate and B2B/B2C rules as config (not stated here); prices displayed VAT-inclusive for consumers if required (TO VERIFY consumer protection rules).
- **Data:** invoices retained for the statutory period (TO VERIFY); stored in KSA region if required by customer contracts or regulation (TO VERIFY).
- **Consumer rules:** clear cancellation, refund policy in Arabic, e-commerce law obligations (TO VERIFY KSA E-Commerce Law).

---
## 11. Gateway strategy: global reach + lowest fees + easiest checkout (decision 2026-12-03, Othman t571u)
Fees are quoted **only where read from the provider's own page** (source + date). Everything else is TO VERIFY. Fees change, so re-check before contracting.

### 11.1 Comparison (KSA-registered company)

| Criterion | **Paddle** (merchant of record) | **Lemon Squeezy** (MoR) | **Tap Payments** (KSA PSP) | **Moyasar** (KSA PSP) | **HyperPay** (KSA PSP) | **Stripe** | **PayPal** |
|---|---|---|---|---|---|---|---|
| Can a KSA company sign up? | **Yes.** SA is not on Paddle's unsupported list (paddle.com/help, read 2026-12-03) and SA is listed as a supported sales country (developer.paddle.com) | TO VERIFY (payouts to 200+ countries per lemonsqueezy.com/pricing; seller eligibility TO VERIFY) | **Yes**, SAMA-licensed (tap.company/en-sa, read 2026-12-03) | **Yes**, KSA-focused ("currently focuses on … Saudi Arabia only", moyasar.com FAQ) | Yes (TO VERIFY) | **No.** Saudi Arabia is not on stripe.com/global (read 2026-12-03); only via a foreign entity, e.g. a US LLC | TO VERIFY receiving/withdrawal for KSA business accounts |
| Global buyers | 200+ countries (developer.paddle.com) | global, 95–130+ currencies (their page) | KSA/GCC focus; international cards accepted (fees TO VERIFY) | international cards need Moyasar's written approval (Moyasar terms) | TO VERIFY | 195+ countries (Stripe page), but not open to us | very wide (TO VERIFY) |
| Published fee | **5% + 50¢ per checkout transaction, all-inclusive** (paddle.com/pricing, read 2026-12-03) | **5% + 50¢ per transaction**, some extra fees possible (lemonsqueezy.com/pricing, read 2026-12-03) | Tap blog (2023): **mada 1%, capped at SAR 200**. Current terms TO VERIFY (third parties cite different figures) | "contact sales" (official FAQ) | not read | n/a | not read (TO VERIFY) |
| Tax/VAT | Paddle collects and remits sales tax/VAT worldwide as MoR | LS collects/remits as MoR | we handle VAT + ZATCA | we handle | we handle | — | we handle |
| ZATCA e-invoicing | Paddle invoices the buyer. Our ZATCA obligation becomes invoicing Paddle (treatment TO VERIFY with accountant) | similar (TO VERIFY) | **we must issue Fatoora invoices** | we must | we must | — | we must |
| mada | TO VERIFY (likely not) | TO VERIFY | **yes** | **yes** | yes | — | no |
| Apple Pay / Google Pay | Apple Pay/Google Pay (TO VERIFY list) | TO VERIFY | Apple Pay yes; Google Pay TO VERIFY | Apple Pay, Samsung Pay (FAQ) | TO VERIFY | — | — |
| STC Pay | no (TO VERIFY) | no | TO VERIFY | **yes** (FAQ) | TO VERIFY | — | — |
| 3DS/SCA | handled by Paddle | handled | supported (TO VERIFY 3DS2) | supported (TO VERIFY) | TO VERIFY | — | yes |
| Subscriptions | yes, built in | yes | Tap billing/recurring (TO VERIFY, especially mada recurring) | tokens + our own scheduler (TO VERIFY) | TO VERIFY | — | yes |
| Payout to a Saudi bank | wire/Payoneer, monthly; payout currencies exclude SAR (USD etc.); up to $15 SWIFT fee in some countries (paddle.com/help) | bank wire/PayPal, twice a month (their page) | **SAR to a Saudi business account** (tap.company) | SAR, within 7 working days, min SAR 100 (Moyasar terms) | SAR (TO VERIFY) | — | TO VERIFY |
| Checkout UX | hosted/overlay checkout, localized, many methods | hosted overlay | hosted/embedded, Arabic/English | hosted form, Arabic | hosted | — | redirect/popup |

### 11.2 Decision: two providers routed by buyer, behind one interface
- **Primary: Paddle (merchant of record) for global buyers.** It accepts buyers worldwide, handles all sales tax/VAT outside KSA, supports subscriptions and dunning, needs one integration and gives the simplest checkout. The all-inclusive fee (5% + 50¢, official page) replaces the cost and risk of global tax registrations. **Lemon Squeezy** is the drop-in MoR alternative if Paddle onboarding fails (same published fee). Its ownership/roadmap is TO VERIFY.
- **Secondary (KSA/GCC buyers): Tap Payments.** It is SAMA-licensed, supports mada/Apple Pay (STC Pay TO VERIFY) and settles in SAR to a Saudi bank. Tap's own published mada rate (1%, capped at SAR 200, 2023 blog) is far below a 5% MoR fee for Saudi customers (current terms TO VERIFY). It requires our own VAT + ZATCA Fatoora invoicing (§10). **Moyasar** is the KSA fallback (official pricing via sales).
- **Not now:** Stripe (no KSA entity support per its official list), PayPal (offered inside Paddle/LS checkout where available, TO VERIFY; not a separate integration), HyperPay (setup costs and terms TO VERIFY).
- **Routing:** `country ∈ {SA}` (later GCC, after review) → Tap (SAR, mada first); otherwise → Paddle (localized currency). The user can switch method ("Pay with card in USD" ↔ "Pay with mada") on the checkout step. Phase 1 of billing may launch **Paddle-only** for speed, with Tap added for KSA buyers once ZATCA invoicing is ready (TO DECIDE).
- **Easiest flow:** plan → one click "Continue to secure checkout" → provider overlay/hosted page (Apple Pay first on Apple devices, mada first in KSA) → webhook-confirmed activation. No card data ever touches our servers (SAQ-A target).

### 11.3 Provider-agnostic interface (supersedes the §2 sketch, compatible with it)
```ts
export type ProviderId = 'paddle' | 'lemonsqueezy' | 'tap' | 'moyasar';
export interface PaymentProvider {
  id: ProviderId;
  role: 'merchant_of_record' | 'psp';
  supports(input: { country: string; currency: string; method?: 'card'|'mada'|'applepay'|'googlepay'|'stcpay'|'paypal' }): boolean;
  createCheckout(i: { workspaceId: string; priceKey: string; currency: string; buyerCountry: string; locale: 'ar'|'en'|string;
                      successUrl: string; cancelUrl: string; idempotencyKey: string }): Promise<{ url: string; providerRef: string }>;
  manageSubscription?(i: { providerSubId: string; action: 'cancel_at_period_end'|'resume'|'change_plan'; priceKey?: string; idempotencyKey: string }): Promise<void>;
  refund(i: { providerPaymentId: string; amountMinor: bigint; currency: string; reason: string; idempotencyKey: string }): Promise<{ providerRefundId: string }>;
  verifyWebhook(rawBody: Buffer, headers: Headers): NormalizedEvent;     // throws on bad signature/timestamp
  fetchForReconciliation(i: { from: Date; to: Date; cursor?: string }): Promise<{ items: ProviderTxn[]; next?: string }>;
  invoicing: 'provider_issues' | 'we_issue_zatca';                       // MoR vs PSP
}
export interface PaymentRouter { pick(i: { buyerCountry: string; currency: string; preferredMethod?: string }): ProviderId }
```
Normalized events: `checkout.completed`, `payment.succeeded`, `payment.failed`, `subscription.activated|updated|past_due|canceled`, `refund.succeeded`, `chargeback.opened|closed`. Credits effects of these events are consumed per ADR-005 (not defined here).
