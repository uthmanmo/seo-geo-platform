import { beforeEach, describe, expect, it, vi } from "vitest";

const SITE = "11111111-1111-4111-8111-111111111111";
const RUN = "22222222-2222-4222-8222-222222222222";
const calls: string[][] = [];
const state: { start: unknown; cancel: unknown } = { start: null, cancel: null };

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("../../../../../../../../lib/workspace-context", () => ({
  getWorkspaceContext: () => Promise.resolve({ userId: "u1", workspaceId: "w1", role: "admin" }),
}));
vi.mock("../../../../../../../../lib/audit-runs-service", () => ({
  startAudit: (...args: string[]) => {
    calls.push(["start", ...args]);
    return Promise.resolve(state.start);
  },
  cancelAudit: (...args: string[]) => {
    calls.push(["cancel", ...args]);
    return Promise.resolve(state.cancel);
  },
}));

import { cancelAuditAction, startAuditAction } from "./actions";

async function target(run: () => Promise<void>): Promise<string> {
  try {
    await run();
  } catch (e) {
    return (e as Error).message.replace("REDIRECT ", "");
  }
  return "no redirect";
}
const form = (entries: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
};

beforeEach(() => {
  calls.length = 0;
});

describe("startAuditAction", () => {
  it("takes the actor from the session and the key from the form", async () => {
    state.start = { ok: true, runId: RUN, created: true };
    const to = await target(() =>
      startAuditAction("en", "acme", SITE, form({ key: RUN, userId: "attacker" })),
    );
    expect(to).toBe(`/en/w/acme/sites/${SITE}/audit?notice=started`);
    expect(calls[0]).toEqual(["start", "u1", "w1", SITE, RUN]);
  });
  it("replaces a bad key and reports an existing run as a notice", async () => {
    state.start = { ok: true, runId: RUN, created: false };
    const to = await target(() => startAuditAction("en", "acme", SITE, form({ key: "nope" })));
    expect(to).toContain("notice=existing");
    expect(calls[0]?.[4]).toMatch(/^[0-9a-f-]{36}$/);
    expect(calls[0]?.[4]).not.toBe("nope");
  });
  it("turns a service error into a fixed code", async () => {
    state.start = { ok: false, error: "site_not_verified" };
    const to = await target(() => startAuditAction("en", "acme", SITE, form({})));
    expect(to).toBe(`/en/w/acme/sites/${SITE}/audit?error=site_not_verified`);
  });
  it("refuses a bad site id before calling the service", async () => {
    const to = await target(() => startAuditAction("en", "acme", "not-a-uuid", form({})));
    expect(to).toBe("/en/w/acme/sites?error=generic");
    expect(calls).toHaveLength(0);
  });
  it("sends an unknown locale to login", async () => {
    const to = await target(() => startAuditAction("xx", "acme", SITE, form({})));
    expect(to).toBe("/ar/login");
  });
});

describe("cancelAuditAction", () => {
  it("passes the route site and selected run together and reports the result", async () => {
    state.cancel = { ok: true, outcome: "cancel_requested" };
    expect(await target(() => cancelAuditAction("en", "acme", SITE, form({ runId: RUN })))).toBe(
      `/en/w/acme/sites/${SITE}/audit`,
    );
    state.cancel = { ok: true, outcome: "finished" };
    expect(
      await target(() => cancelAuditAction("en", "acme", SITE, form({ runId: RUN }))),
    ).toContain("notice=cancelFinished");
    expect(calls[0]).toEqual(["cancel", "u1", "w1", SITE, RUN]);
  });
  it("returns to the audit status after immediate cancellation, without a pending notice", async () => {
    state.cancel = { ok: true, outcome: "canceled" };
    expect(await target(() => cancelAuditAction("en", "acme", SITE, form({ runId: RUN })))).toBe(
      `/en/w/acme/sites/${SITE}/audit`,
    );
    expect(calls).toEqual([["cancel", "u1", "w1", SITE, RUN]]);
  });
  it("refuses a missing or bad run id without calling the service", async () => {
    expect(await target(() => cancelAuditAction("en", "acme", SITE, form({})))).toContain(
      "error=invalid",
    );
    expect(
      await target(() => cancelAuditAction("en", "acme", SITE, form({ runId: "x" }))),
    ).toContain("error=invalid");
    expect(calls).toHaveLength(0);
  });
  it("maps not_found to invalid and keeps forbidden", async () => {
    state.cancel = { ok: false, error: "not_found" };
    expect(
      await target(() => cancelAuditAction("en", "acme", SITE, form({ runId: RUN }))),
    ).toContain("error=invalid");
    state.cancel = { ok: false, error: "forbidden" };
    expect(
      await target(() => cancelAuditAction("en", "acme", SITE, form({ runId: RUN }))),
    ).toContain("error=forbidden");
  });
});
