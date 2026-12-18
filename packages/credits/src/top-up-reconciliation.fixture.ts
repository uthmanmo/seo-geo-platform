import { createHash } from "node:crypto";

interface Quote {
  sku: string;
  version: string;
  units: number;
  totalMinor: number;
  taxMinor: number;
  currency: string;
}
interface Order extends Quote {
  workspaceId: string;
  buyerId: string;
  orderId: string;
  checkoutId: string;
  provider: string;
  processorAccount: string;
  expiresAt: number;
}
interface VerifiedEvent {
  /** This type stands only for a terminal event checked by a provider-specific fixture verifier. */
  workspaceId: string;
  orderId: string;
  checkoutId: string;
  provider: string;
  processorAccount: string;
  eventId: string;
  economicId: string;
  sku: string;
  version: string;
  totalMinor: number;
  taxMinor: number;
  currency: string;
  paidAt: number;
  state: "paid" | "pending" | "failed" | "disputed";
}
const key = /^[a-zA-Z0-9:_-]{1,100}$/;
const count = (value: number, min = 1) =>
  Number.isSafeInteger(value) && value >= min && value <= 2147483647;

/** Illustrates start authorization; does not quote, create checkout, contact a provider or charge. */
export function canStageTopUpFixture(
  quote: Quote,
  buyer: { confirmedBillingRole: boolean; confirmedTerms: boolean },
) {
  return (
    buyer.confirmedBillingRole &&
    buyer.confirmedTerms &&
    key.test(quote.sku) &&
    key.test(quote.version) &&
    count(quote.units) &&
    count(quote.totalMinor) &&
    count(quote.taxMinor, 0) &&
    quote.taxMinor <= quote.totalMinor &&
    /^[A-Z]{3}$/.test(quote.currency)
  );
}

/** Computes an internal fixture candidate. Redirects and unchecked webhook bodies must pass null. */
export function reconcileTopUpFixture(
  order: Readonly<Order>,
  event: Readonly<VerifiedEvent> | null,
) {
  if (event === null) return { status: "pending" } as const;
  const support = { status: "support_needed" } as const;
  if (
    !canStageTopUpFixture(order, { confirmedBillingRole: true, confirmedTerms: true }) ||
    ![
      order.workspaceId,
      order.buyerId,
      order.orderId,
      order.checkoutId,
      order.provider,
      order.processorAccount,
      event.eventId,
    ].every((id) => key.test(id)) ||
    !Number.isSafeInteger(order.expiresAt) ||
    order.expiresAt <= 0 ||
    order.provider !== event.provider ||
    order.processorAccount !== event.processorAccount ||
    order.workspaceId !== event.workspaceId ||
    order.orderId !== event.orderId ||
    order.checkoutId !== event.checkoutId ||
    order.sku !== event.sku ||
    order.version !== event.version ||
    order.totalMinor !== event.totalMinor ||
    order.taxMinor !== event.taxMinor ||
    order.currency !== event.currency
  )
    return support;
  if (event.state !== "paid") {
    switch (event.state) {
      case "pending":
        return { status: "pending" } as const;
      case "failed":
        return { status: "denied" } as const;
      default:
        return support;
    }
  }
  if (
    !key.test(event.economicId) ||
    !Number.isSafeInteger(event.paidAt) ||
    event.paidAt <= 0 ||
    event.paidAt >= order.expiresAt
  )
    return support;
  // Scope to the merchant account and economic transaction, not a retried delivery ID.
  const economicKey = `fixture-topup:${createHash("sha256")
    .update(JSON.stringify([event.provider, event.processorAccount, event.economicId]))
    .digest("hex")}`;
  return {
    status: "candidate",
    workspaceId: order.workspaceId,
    orderId: order.orderId,
    units: order.units,
    economicKey,
  } as const;
}
