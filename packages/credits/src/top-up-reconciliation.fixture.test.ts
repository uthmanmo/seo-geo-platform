import { expect, it } from "vitest";
import {
  canStageTopUpFixture as start,
  reconcileTopUpFixture as reconcile,
} from "./top-up-reconciliation.fixture.ts";

const order = {
  workspaceId: "w",
  buyerId: "buyer",
  orderId: "order",
  checkoutId: "checkout",
  provider: "fixture",
  processorAccount: "test-account",
  expiresAt: 2000,
  sku: "fixture-pack",
  version: "one",
  units: 10,
  totalMinor: 2000,
  taxMinor: 200,
  currency: "USD",
} as const;
const paid = {
  ...order,
  economicId: "transaction",
  eventId: "initial-delivery",
  paidAt: 1000,
  state: "paid",
} as const;
it("requires trusted confirmed billing authority and configured final terms", () => {
  expect(start(order, { confirmedBillingRole: false, confirmedTerms: true })).toBe(false);
  expect(start(order, { confirmedBillingRole: true, confirmedTerms: false })).toBe(false);
  expect(
    start({ ...order, taxMinor: 2001 }, { confirmedBillingRole: true, confirmedTerms: true }),
  ).toBe(false);
  expect(start(order, { confirmedBillingRole: true, confirmedTerms: true })).toBe(true);
});
it("redirect or unverified event stays pending; failed or disputed does not issue or debit credits", () => {
  expect(reconcile(order, null)).toEqual({ status: "pending" });
  expect(reconcile(order, { ...paid, state: "pending" })).toEqual({ status: "pending" });
  expect(reconcile(order, { ...paid, state: "failed" })).toEqual({ status: "denied" });
  expect(reconcile(order, { ...paid, state: "disputed" })).toEqual({ status: "support_needed" });
});
it("rejects mismatched economic facts, merchant account, wrong tenant or expired payment", () => {
  for (const change of [
    { workspaceId: "other" },
    { orderId: "other" },
    { checkoutId: "wrong" },
    { processorAccount: "different" },
    { currency: "EUR" },
    { totalMinor: 1999 },
    { taxMinor: 199 },
    { sku: "wrong" },
    { version: "old" },
    { paidAt: 2000 },
  ])
    expect(reconcile(order, { ...paid, ...change })).toEqual({ status: "support_needed" });
});
it("retry evidence yields the same economic key and never passes payment metadata into the candidate", () => {
  const a = reconcile(order, paid);
  if (a.status !== "candidate") throw new Error(a.status);
  expect(a.economicKey).toMatch(/^fixture-topup:[a-f0-9]{64}$/);
  expect(a).toEqual({
    status: "candidate",
    workspaceId: order.workspaceId,
    orderId: order.orderId,
    units: 10,
    economicKey: a.economicKey,
  });
  expect(reconcile(order, { ...paid, eventId: "second-delivery" })).toEqual(a);
  expect(reconcile(order, { ...paid, economicId: "other-transaction" })).not.toEqual(a);
});

it("binds non-paid events to the same order before classifying them", () => {
  for (const state of ["pending", "failed", "disputed"] as const) {
    expect(reconcile(order, { ...paid, state, workspaceId: "other" })).toEqual({
      status: "support_needed",
    });
    expect(reconcile(order, { ...paid, state, totalMinor: order.totalMinor + 1 })).toEqual({
      status: "support_needed",
    });
  }
});

it("never proposes fulfillment for an unknown runtime state", () => {
  const event = { ...paid, state: "unrecognized" } as unknown as Parameters<typeof reconcile>[1];
  expect(reconcile(order, event)).toEqual({ status: "support_needed" });
});
