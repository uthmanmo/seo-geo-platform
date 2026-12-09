import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { LedgerError, type LedgerErrorCode } from "./errors.ts";
import { Ledger } from "./ledger.ts";

let cluster: TestCluster;
let db: TestDatabase;
let app: pg.Pool;
let admin: pg.Pool;
let ledger: Ledger;
let actor: string;

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  app = new pg.Pool({ ...db.user, max: 20 });
  admin = new pg.Pool({ ...db.admin, max: 4 });
  ledger = new Ledger({ pool: app });
  actor = randomUUID();
  await admin.query("insert into users (id, email) values ($1, $2)", [
    actor,
    `actor-${actor}@example.test`,
  ]);
}, 120_000);
afterAll(async () => {
  await app.end();
  await admin.end();
  await db.drop();
  await cluster.stop();
});

let n = 0;
const key = (p = "k"): string => `${p}:${String(Date.now())}:${String(n++)}`;

async function workspace(credits = 0): Promise<string> {
  const id = randomUUID();
  await admin.query(
    "insert into workspaces (id, name, slug, created_by) values ($1, 'W', $2, $3)",
    [id, `w-${id.slice(0, 12)}`, actor],
  );
  if (credits > 0)
    await ledger.grant(id, { amount: credits, key: key("seed"), actorUserId: actor });
  return id;
}

async function code(p: Promise<unknown>): Promise<LedgerErrorCode | "no_error"> {
  try {
    await p;
    return "no_error";
  } catch (error) {
    if (error instanceof LedgerError) return error.code;
    throw error;
  }
}

const sumFor = async (ws: string, reservation: string): Promise<number> =>
  Number(
    (
      await admin.query<{ s: string }>(
        "select coalesce(sum(amount),0)::text s from credit_ledger where workspace_id = $1 and reservation_id = $2",
        [ws, reservation],
      )
    ).rows[0]?.s,
  );
const rowCount = async (ws: string): Promise<number> =>
  Number(
    (
      await admin.query<{ c: string }>(
        "select count(*)::text c from credit_ledger where workspace_id = $1",
        [ws],
      )
    ).rows[0]?.c,
  );
const rawBalance = async (ws: string): Promise<number> =>
  Number(
    (
      await admin.query<{ s: string }>(
        "select coalesce(sum(amount),0)::text s from credit_ledger where workspace_id = $1",
        [ws],
      )
    ).rows[0]?.s,
  );
const makeOverdue = (id: string): Promise<unknown> =>
  admin.query(
    "update credit_reservations set expires_at = now() - interval '1 minute' where id = $1",
    [id],
  );

describe("grant, purchase, adjust", () => {
  it("add credits, write an audit row, and a replay changes nothing", async () => {
    const ws = await workspace();
    const k = key();
    expect(await ledger.grant(ws, { amount: 100, key: k, actorUserId: actor })).toEqual({
      replay: false,
    });
    expect(await ledger.grant(ws, { amount: 100, key: k, actorUserId: actor })).toEqual({
      replay: true,
    });
    expect(await ledger.balance(ws)).toBe(100);
    expect(await rowCount(ws)).toBe(1);
    const audit = await admin.query(
      "select action, actor_user_id from audit_log where workspace_id = $1",
      [ws],
    );
    expect(audit.rows).toEqual([{ action: "credits.grant", actor_user_id: actor }]);
    await ledger.purchase(ws, { amount: 5, key: key(), actorUserId: actor });
    await ledger.adjust(ws, { amount: 1, key: key(), actorUserId: actor, reason: "goodwill" });
    expect(await ledger.balance(ws)).toBe(106);
  });

  it("the same key with a different amount, kind or actor is a conflict, never another result", async () => {
    const ws = await workspace();
    const k = key();
    await ledger.grant(ws, { amount: 10, key: k, actorUserId: actor });
    expect(await code(ledger.grant(ws, { amount: 11, key: k, actorUserId: actor }))).toBe(
      "idempotency_conflict",
    );
    expect(await code(ledger.purchase(ws, { amount: 10, key: k, actorUserId: actor }))).toBe(
      "idempotency_conflict",
    );
    expect(await code(ledger.reserve(ws, { amount: 1, key: k }))).toBe("idempotency_conflict");
    expect(await ledger.balance(ws)).toBe(10);
  });

  it("the same key in two workspaces is two separate entries", async () => {
    const a = await workspace();
    const b = await workspace();
    const k = key();
    await ledger.grant(a, { amount: 10, key: k, actorUserId: actor });
    await ledger.grant(b, { amount: 20, key: k, actorUserId: actor });
    expect([await ledger.balance(a), await ledger.balance(b)]).toEqual([10, 20]);
  });

  it("reject bad amounts, keys, a missing reason and a bad actor", async () => {
    const ws = await workspace();
    for (const amount of [
      0,
      -5,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      1_000_000_001,
      "5" as unknown as number,
    ]) {
      expect(
        await code(ledger.grant(ws, { amount, key: key(), actorUserId: actor })),
        String(amount),
      ).toBe("invalid_amount");
    }
    for (const bad of ["", " ", "a b", "x#release", "é", "x".repeat(191), 5 as unknown as string]) {
      expect(
        await code(ledger.grant(ws, { amount: 1, key: bad, actorUserId: actor })),
        JSON.stringify(bad),
      ).toBe("invalid_key");
    }
    expect(
      await code(ledger.adjust(ws, { amount: 1, key: key(), actorUserId: actor, reason: "  " })),
    ).toBe("reason_required");
    expect(await code(ledger.grant(ws, { amount: 1, key: key(), actorUserId: "nope" }))).toBe(
      "invalid_key",
    );
    expect(await rowCount(ws)).toBe(0);
  });
});

describe("reserve", () => {
  it("fails without enough credits, writes nothing, and the same key works after a grant", async () => {
    const ws = await workspace(5);
    const k = key();
    expect(await code(ledger.reserve(ws, { amount: 6, key: k }))).toBe("insufficient_credits");
    expect(await rowCount(ws)).toBe(1);
    await ledger.grant(ws, { amount: 5, key: key(), actorUserId: actor });
    const r = await ledger.reserve(ws, { amount: 6, key: k });
    expect(r.replay).toBe(false);
    expect(await ledger.balance(ws)).toBe(4);
    expect(await ledger.reservedTotal(ws)).toBe(6);
  });

  it("a replay returns the same reservation and writes nothing", async () => {
    const ws = await workspace(10);
    const k = key();
    const a = await ledger.reserve(ws, { amount: 4, key: k });
    const b = await ledger.reserve(ws, { amount: 4, key: k });
    expect(b).toEqual({ replay: true, reservationId: a.reservationId });
    expect(await rowCount(ws)).toBe(2);
    expect(await code(ledger.reserve(ws, { amount: 5, key: k }))).toBe("idempotency_conflict");
  });

  it("five parallel duplicates of one request make exactly one reservation", async () => {
    const ws = await workspace(10);
    const k = key();
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map(() => ledger.reserve(ws, { amount: 3, key: k })),
    );
    expect(new Set(results.map((r) => r.reservationId)).size).toBe(1);
    expect(results.filter((r) => !r.replay)).toHaveLength(1);
    expect(await ledger.balance(ws)).toBe(7);
    expect(
      (
        await admin.query(
          "select count(*)::int c from credit_reservations where workspace_id = $1",
          [ws],
        )
      ).rows[0],
    ).toEqual({ c: 1 });
  });

  it("50 parallel reserves against credits for 10 never overspend", async () => {
    const ws = await workspace(10);
    const results = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        code(ledger.reserve(ws, { amount: 1, key: `par:${ws}:${String(i)}` })),
      ),
    );
    expect(results.filter((r) => r === "no_error")).toHaveLength(10);
    expect(results.filter((r) => r === "insufficient_credits")).toHaveLength(40);
    expect(await ledger.balance(ws)).toBe(0);
    expect(await rawBalance(ws)).toBe(0);
  }, 60_000);

  it("parallel reserves of different sizes stay within the balance", async () => {
    const ws = await workspace(100);
    const sizes = Array.from({ length: 30 }, (_, i) => (i % 7) + 3);
    const results = await Promise.all(
      sizes.map((amount, i) => code(ledger.reserve(ws, { amount, key: `mix:${ws}:${String(i)}` }))),
    );
    expect(results.every((r) => r === "no_error" || r === "insufficient_credits")).toBe(true);
    const balance = await rawBalance(ws);
    expect(balance).toBeGreaterThanOrEqual(0);
    expect(balance).toBeLessThan(3);
  }, 60_000);

  it("validates the expiry and uses the configured default", async () => {
    const ws = await workspace(10);
    expect(await code(ledger.reserve(ws, { amount: 1, key: key(), expiresInMinutes: 0 }))).toBe(
      "invalid_expiry",
    );
    expect(
      await code(ledger.reserve(ws, { amount: 1, key: key(), expiresInMinutes: 24 * 60 + 1 })),
    ).toBe("invalid_expiry");
    const r = await ledger.reserve(ws, { amount: 1, key: key() });
    const row = await admin.query<{ m: string }>(
      "select round(extract(epoch from (expires_at - created_at)) / 60)::text m from credit_reservations where id = $1",
      [r.reservationId],
    );
    expect(row.rows[0]?.m).toBe("15");
  });
});

describe("commit, release, expire", () => {
  it("a full commit keeps the charge; a partial commit releases the difference; conservation holds", async () => {
    const ws = await workspace(100);
    const full = await ledger.reserve(ws, { amount: 10, key: key() });
    await ledger.commit(ws, full.reservationId, 10, key());
    expect(await sumFor(ws, full.reservationId)).toBe(-10);
    const part = await ledger.reserve(ws, { amount: 10, key: key() });
    expect(await sumFor(ws, part.reservationId)).toBe(-10);
    await ledger.commit(ws, part.reservationId, 4, key());
    expect(await sumFor(ws, part.reservationId)).toBe(-4);
    const zero = await ledger.reserve(ws, { amount: 10, key: key() });
    await ledger.commit(ws, zero.reservationId, 0, key());
    expect(await sumFor(ws, zero.reservationId)).toBe(0);
    expect(await ledger.balance(ws)).toBe(100 - 10 - 4);
  });

  it("a commit replay changes nothing; an over-charge, a second commit and a later release are refused", async () => {
    const ws = await workspace(50);
    const r = await ledger.reserve(ws, { amount: 10, key: key() });
    expect(await code(ledger.commit(ws, r.reservationId, 11, key()))).toBe("invalid_amount");
    expect(await code(ledger.commit(ws, r.reservationId, -1, key()))).toBe("invalid_amount");
    const k = key();
    await ledger.commit(ws, r.reservationId, 6, k);
    const rows = await rowCount(ws);
    expect(await ledger.commit(ws, r.reservationId, 6, k)).toEqual({ replay: true });
    expect(await code(ledger.commit(ws, r.reservationId, 7, k))).toBe("idempotency_conflict");
    expect(await rowCount(ws)).toBe(rows);
    expect(await code(ledger.commit(ws, r.reservationId, 6, key()))).toBe("reservation_not_held");
    expect(await code(ledger.release(ws, r.reservationId, key()))).toBe("reservation_not_held");
    expect(await ledger.balance(ws)).toBe(44);
  });

  it("release returns everything once", async () => {
    const ws = await workspace(20);
    const r = await ledger.reserve(ws, { amount: 8, key: key() });
    const k = key();
    await ledger.release(ws, r.reservationId, k);
    expect(await ledger.release(ws, r.reservationId, k)).toEqual({ replay: true });
    expect(await code(ledger.release(ws, r.reservationId, key()))).toBe("reservation_not_held");
    expect(await ledger.balance(ws)).toBe(20);
    expect(await sumFor(ws, r.reservationId)).toBe(0);
  });

  it("expire refuses a reservation that is not overdue, and releases an overdue one once", async () => {
    const ws = await workspace(20);
    const r = await ledger.reserve(ws, { amount: 8, key: key() });
    expect(await code(ledger.expire(ws, r.reservationId))).toBe("not_expired");
    await makeOverdue(r.reservationId);
    expect(await ledger.expire(ws, r.reservationId)).toEqual({ replay: false });
    expect(await ledger.expire(ws, r.reservationId)).toEqual({ replay: true });
    expect(await ledger.balance(ws)).toBe(20);
    expect(
      (await admin.query("select status from credit_reservations where id = $1", [r.reservationId]))
        .rows[0],
    ).toEqual({ status: "expired" });
  });

  it("the expiry job releases overdue reservations across workspaces and a re-run does nothing", async () => {
    const a = await workspace(10);
    const b = await workspace(10);
    const ra = await ledger.reserve(a, { amount: 5, key: key() });
    const rb = await ledger.reserve(b, { amount: 5, key: key() });
    const live = await ledger.reserve(b, { amount: 1, key: key() });
    await makeOverdue(ra.reservationId);
    await makeOverdue(rb.reservationId);
    const first = await ledger.expireStale(500);
    expect(first.expired).toBeGreaterThanOrEqual(2);
    expect(await ledger.balance(a)).toBe(10);
    expect(await ledger.balance(b)).toBe(9);
    const second = await ledger.expireStale(500);
    expect(second.expired).toBe(0);
    expect(
      (
        await admin.query("select status from credit_reservations where id = $1", [
          live.reservationId,
        ])
      ).rows[0],
    ).toEqual({ status: "held" });
  });

  it("commit and expire racing on one reservation have exactly one winner and keep conservation", async () => {
    for (let round = 0; round < 8; round += 1) {
      const ws = await workspace(10);
      const r = await ledger.reserve(ws, { amount: 10, key: key() });
      await makeOverdue(r.reservationId);
      const results = await Promise.all([
        code(ledger.commit(ws, r.reservationId, 10, key())),
        code(ledger.expire(ws, r.reservationId)),
      ]);
      expect(results.filter((x) => x === "no_error")).toHaveLength(1);
      expect(results).toContain("reservation_not_held");
      const status = (
        await admin.query<{ status: string }>(
          "select status from credit_reservations where id = $1",
          [r.reservationId],
        )
      ).rows[0]?.status;
      expect(await sumFor(ws, r.reservationId)).toBe(status === "committed" ? -10 : 0);
    }
  });

  it("commit and release racing have exactly one winner", async () => {
    for (let round = 0; round < 8; round += 1) {
      const ws = await workspace(10);
      const r = await ledger.reserve(ws, { amount: 10, key: key() });
      const results = await Promise.all([
        code(ledger.commit(ws, r.reservationId, 3, key())),
        code(ledger.release(ws, r.reservationId, key())),
      ]);
      expect(results.filter((x) => x === "no_error")).toHaveLength(1);
      const balance = await rawBalance(ws);
      expect([7, 10]).toContain(balance);
    }
  });

  it("a reservation of another workspace is not found, whatever the operation", async () => {
    const a = await workspace(10);
    const b = await workspace(10);
    const r = await ledger.reserve(a, { amount: 5, key: key() });
    expect(await code(ledger.commit(b, r.reservationId, 1, key()))).toBe("reservation_not_found");
    expect(await code(ledger.release(b, r.reservationId, key()))).toBe("reservation_not_found");
    expect(await code(ledger.expire(b, r.reservationId))).toBe("reservation_not_found");
    expect(await code(ledger.refund(b, r.reservationId, 1, key()))).toBe("reservation_not_found");
    expect(await code(ledger.commit(b, "not-a-uuid", 1, key()))).toBe("reservation_not_found");
    expect(await ledger.balance(a)).toBe(5);
    expect(await ledger.balance(b)).toBe(10);
  });
});

describe("refund", () => {
  it("only after a commit, never above the charge in total, and a replay is harmless", async () => {
    const ws = await workspace(100);
    const r = await ledger.reserve(ws, { amount: 10, key: key() });
    expect(await code(ledger.refund(ws, r.reservationId, 1, key()))).toBe(
      "reservation_not_committed",
    );
    await ledger.commit(ws, r.reservationId, 6, key());
    expect(await code(ledger.refund(ws, r.reservationId, 7, key()))).toBe("refund_exceeds_charge");
    const k = key();
    await ledger.refund(ws, r.reservationId, 4, k);
    expect(await ledger.refund(ws, r.reservationId, 4, k)).toEqual({ replay: true });
    expect(await code(ledger.refund(ws, r.reservationId, 3, key()))).toBe("refund_exceeds_charge");
    await ledger.refund(ws, r.reservationId, 2, key());
    expect(await code(ledger.refund(ws, r.reservationId, 1, key()))).toBe("refund_exceeds_charge");
    expect(await ledger.balance(ws)).toBe(100);
    expect(await code(ledger.refund(ws, r.reservationId, 0, key()))).toBe("invalid_amount");
  });

  it("parallel refunds together never exceed the charge", async () => {
    const ws = await workspace(100);
    const r = await ledger.reserve(ws, { amount: 10, key: key() });
    await ledger.commit(ws, r.reservationId, 10, key());
    const results = await Promise.all(
      Array.from({ length: 10 }, () => code(ledger.refund(ws, r.reservationId, 3, key()))),
    );
    expect(results.filter((x) => x === "no_error")).toHaveLength(3);
    expect(await sumFor(ws, r.reservationId)).toBe(-1);
  });
});

describe("append-only and access", () => {
  it("UPDATE, DELETE and TRUNCATE raise for the superuser; the owner is refused or sees no rows", async () => {
    const ws = await workspace(5);
    await expect(
      admin.query("update credit_ledger set amount = 99 where workspace_id = $1", [ws]),
    ).rejects.toThrow(/append-only/);
    await expect(
      admin.query("delete from credit_ledger where workspace_id = $1", [ws]),
    ).rejects.toThrow(/append-only/);
    await expect(admin.query("truncate credit_ledger")).rejects.toThrow(/append-only/);
    const owner = new pg.Pool({ ...db.owner, max: 1 });
    try {
      // FORCE ROW LEVEL SECURITY with no owner policy on the ledger: the owner matches no rows.
      expect(
        (await owner.query("update credit_ledger set amount = 99 where workspace_id = $1", [ws]))
          .rowCount,
      ).toBe(0);
      expect(
        (await owner.query("delete from credit_ledger where workspace_id = $1", [ws])).rowCount,
      ).toBe(0);
      await expect(owner.query("truncate credit_ledger")).rejects.toThrow(/append-only|permission/);
    } finally {
      await owner.end();
    }
    expect(await ledger.balance(ws)).toBe(5);
    expect(await rawBalance(ws)).toBe(5);
  });

  it("app_user cannot update, delete or truncate the ledger, or insert with no workspace set", async () => {
    const ws = await workspace(5);
    await expect(app.query("update credit_ledger set amount = 99")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(app.query("delete from credit_ledger")).rejects.toMatchObject({ code: "42501" });
    await expect(app.query("truncate credit_ledger")).rejects.toMatchObject({ code: "42501" });
    await expect(
      app.query(
        "insert into credit_ledger (workspace_id, kind, amount, idempotency_key) values ($1, 'grant', 1000, 'sneaky')",
        [ws],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    expect((await app.query("select * from credit_ledger")).rowCount).toBe(0);
    expect(await ledger.balance(ws)).toBe(5);
  });

  it("with workspace A set, app_user cannot write or read workspace B", async () => {
    const a = await workspace(5);
    const b = await workspace(7);
    const c = await app.connect();
    try {
      await c.query("begin");
      await c.query("select set_config('app.workspace_id', $1, true)", [a]);
      await expect(
        c.query(
          "insert into credit_ledger (workspace_id, kind, amount, idempotency_key) values ($1, 'grant', 1000, 'x-ws')",
          [b],
        ),
      ).rejects.toMatchObject({ code: "42501" });
      await c.query("rollback");
      await c.query("begin");
      await c.query("select set_config('app.workspace_id', $1, true)", [a]);
      expect(
        (await c.query("select * from credit_ledger where workspace_id = $1", [b])).rowCount,
      ).toBe(0);
      expect(
        (await c.query<{ b: string }>("select credit_balance($1)::text b", [b])).rows[0]?.b,
      ).toBe("0");
      await c.query("rollback");
    } finally {
      c.release();
    }
    expect(await ledger.balance(b)).toBe(7);
  });

  it("the stale-reservation function returns ids only, for held and overdue rows", async () => {
    const ws = await workspace(5);
    const r = await ledger.reserve(ws, { amount: 1, key: key() });
    const before = await app.query("select * from ledger_expired_reservations(1000)");
    expect(
      before.rows.some((x: { reservation_id: string }) => x.reservation_id === r.reservationId),
    ).toBe(false);
    expect(Object.keys(before.fields.map((f) => f.name))).toHaveLength(2);
    await makeOverdue(r.reservationId);
    const after = await app.query("select * from ledger_expired_reservations(1000)");
    expect(
      after.rows.some((x: { reservation_id: string }) => x.reservation_id === r.reservationId),
    ).toBe(true);
  });
});

describe("random sequences keep every invariant", () => {
  function rng(seed: number): () => number {
    let s = seed;
    return () => {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
  }

  it("balance is the sum, never negative, and each reservation is conserved", async () => {
    for (const seed of [1, 2, 3]) {
      const next = rng(seed);
      const ws = await workspace(50);
      const open: { id: string; amount: number }[] = [];
      const committed: { id: string; actual: number }[] = [];
      for (let step = 0; step < 60; step += 1) {
        const pick = next();
        try {
          if (pick < 0.35) {
            const amount = 1 + Math.floor(next() * 20);
            const r = await ledger.reserve(ws, { amount, key: key("p") });
            open.push({ id: r.reservationId, amount });
          } else if (pick < 0.55 && open.length > 0) {
            const [r] = open.splice(Math.floor(next() * open.length), 1);
            if (r) {
              const actual = Math.floor(next() * (r.amount + 1));
              await ledger.commit(ws, r.id, actual, key("p"));
              committed.push({ id: r.id, actual });
            }
          } else if (pick < 0.7 && open.length > 0) {
            const [r] = open.splice(Math.floor(next() * open.length), 1);
            if (r) await ledger.release(ws, r.id, key("p"));
          } else if (pick < 0.85 && committed.length > 0) {
            const r = committed[Math.floor(next() * committed.length)];
            if (r)
              await ledger
                .refund(ws, r.id, 1 + Math.floor(next() * 5), key("p"))
                .catch((e: unknown) => {
                  if (!(e instanceof LedgerError)) throw e;
                });
          } else {
            await ledger.grant(ws, {
              amount: 1 + Math.floor(next() * 10),
              key: key("p"),
              actorUserId: actor,
            });
          }
        } catch (error) {
          if (!(error instanceof LedgerError) || error.code !== "insufficient_credits") throw error;
        }
        const balance = await ledger.balance(ws);
        expect(balance).toBe(await rawBalance(ws));
        expect(balance).toBeGreaterThanOrEqual(0);
      }
      for (const r of open) expect(await sumFor(ws, r.id)).toBe(-r.amount);
      for (const r of committed)
        expect(await sumFor(ws, r.id)).toBeLessThanOrEqual(
          -r.actual + 0 + (await refundedFor(ws, r.id)),
        );
    }
  }, 120_000);
});

async function refundedFor(ws: string, reservation: string): Promise<number> {
  return Number(
    (
      await admin.query<{ s: string }>(
        "select coalesce(sum(amount),0)::text s from credit_ledger where workspace_id = $1 and reservation_id = $2 and kind = 'refund'",
        [ws, reservation],
      )
    ).rows[0]?.s,
  );
}

describe("period expiry, bucket model", () => {
  const rowsOf = async (ws: string): Promise<{ kind: string; amount: string }[]> =>
    (
      await admin.query<{ kind: string; amount: string }>(
        "select kind, amount::text from credit_ledger where workspace_id = $1 and kind = 'period_expiry' order by created_at",
        [ws],
      )
    ).rows;
  const monthly = async (ws: string, period: string, amount: number): Promise<void> => {
    await ledger.grant(ws, { amount, key: `monthly:${period}:grant`, actorUserId: actor });
  };
  const spend = async (ws: string, amount: number): Promise<void> => {
    const r = await ledger.reserve(ws, { amount, key: key("sp") });
    await ledger.commit(ws, r.reservationId, amount, key("sp"));
  };
  const expire = (ws: string, period: string) =>
    ledger.expirePeriod(ws, { period, actorUserId: actor });

  it("expires the unused allowance as one negative row, and a replay does nothing", async () => {
    const ws = await workspace(0);
    await monthly(ws, "2026-12", 100);
    await spend(ws, 30);
    expect(await expire(ws, "2026-12")).toEqual({ replay: false, expired: 70 });
    expect(await ledger.balance(ws)).toBe(0);
    expect(await rowsOf(ws)).toEqual([{ kind: "period_expiry", amount: "-70" }]);
    expect(await expire(ws, "2026-12")).toEqual({ replay: true, expired: 70 });
    expect(await rowsOf(ws)).toHaveLength(1);
    const audit = await admin.query(
      "select 1 from audit_log where workspace_id = $1 and action = 'credits.period_expiry'",
      [ws],
    );
    expect(audit.rowCount).toBe(1);
  });

  it("purchased credits are never expired while the allowance is unused", async () => {
    const ws = await workspace(0);
    await monthly(ws, "2026-11", 100);
    await ledger.purchase(ws, { amount: 500, key: key(), actorUserId: actor });
    expect((await expire(ws, "2026-11")).expired).toBe(100);
    expect(await ledger.balance(ws)).toBe(500);
  });

  it("usage draws from the allowance first: spending 100 of 100 + 500 leaves the purchase whole", async () => {
    const ws = await workspace(0);
    await monthly(ws, "2026-10", 100);
    await ledger.purchase(ws, { amount: 500, key: key(), actorUserId: actor });
    await spend(ws, 100);
    expect(await expire(ws, "2026-10")).toEqual({ replay: false, expired: 0 });
    expect(await ledger.balance(ws)).toBe(500);
    expect(await rowsOf(ws)).toEqual([]);
  });

  it("spending past the allowance eats the purchase, and the allowance part is already gone", async () => {
    const ws = await workspace(0);
    await monthly(ws, "2026-09", 100);
    await ledger.purchase(ws, { amount: 500, key: key(), actorUserId: actor });
    await spend(ws, 160);
    expect((await expire(ws, "2026-09")).expired).toBe(0);
    expect(await ledger.balance(ws)).toBe(440);
  });

  it("a failed or released reservation gives the credits back to the allowance bucket", async () => {
    const ws = await workspace(0);
    await monthly(ws, "2026-08", 100);
    const r = await ledger.reserve(ws, { amount: 60, key: key() });
    await ledger.release(ws, r.reservationId, key());
    expect((await expire(ws, "2026-08")).expired).toBe(100);
  });

  it("credits held by an open reservation are not expired and stay usable", async () => {
    const ws = await workspace(0);
    await monthly(ws, "2026-07", 100);
    const r = await ledger.reserve(ws, { amount: 60, key: key() });
    expect((await expire(ws, "2026-07")).expired).toBe(40);
    await ledger.commit(ws, r.reservationId, 25, key());
    expect(await ledger.balance(ws)).toBe(35);
  });

  it("no grant for the period, an empty balance, or bad input writes no row", async () => {
    const ws = await workspace(0);
    await ledger.purchase(ws, { amount: 50, key: key(), actorUserId: actor });
    expect(await expire(ws, "2026-06")).toEqual({ replay: false, expired: 0 });
    expect(await ledger.balance(ws)).toBe(50);
    expect(await rowsOf(ws)).toEqual([]);
    expect(await code(expire(ws, "2026-13"))).toBe("invalid_key");
    expect(await code(ledger.expirePeriod(ws, { period: "2026-06", actorUserId: "nope" }))).toBe(
      "invalid_key",
    );
  });

  it("two periods in a row: the next grant is not touched by the earlier expiry", async () => {
    const ws = await workspace(0);
    await monthly(ws, "2026-04", 20);
    expect((await expire(ws, "2026-04")).expired).toBe(20);
    await monthly(ws, "2026-05", 20);
    await spend(ws, 5);
    expect((await expire(ws, "2026-05")).expired).toBe(15);
    expect(await rowsOf(ws)).toHaveLength(2);
    expect(await ledger.balance(ws)).toBe(0);
  });

  it("the December to January rollover looks at the right next grant", async () => {
    const ws = await workspace(0);
    await monthly(ws, "2026-12", 30);
    await monthly(ws, "2027-01", 30);
    await spend(ws, 30);
    // Spending after the January grant is January usage, not December usage.
    expect((await expire(ws, "2026-12")).expired).toBe(30);
  });

  it("the same key with a different actor is a conflict, not a silent replay", async () => {
    const ws = await workspace(0);
    await monthly(ws, "2026-03", 10);
    await expire(ws, "2026-03");
    const other = randomUUID();
    await admin.query("insert into users (id, email) values ($1, $2)", [
      other,
      `o-${other}@example.test`,
    ]);
    expect(await code(ledger.expirePeriod(ws, { period: "2026-03", actorUserId: other }))).toBe(
      "idempotency_conflict",
    );
  });

  it("expiry racing reserves keeps the balance at or above 0 and the ledger sum equal to the balance", async () => {
    const ws = await workspace(0);
    await monthly(ws, "2026-02", 100);
    const results = await Promise.allSettled([
      expire(ws, "2026-02"),
      ...Array.from({ length: 6 }, () => ledger.reserve(ws, { amount: 30, key: key("race") })),
    ]);
    expect(results.some((r) => r.status === "rejected" && !(r.reason instanceof LedgerError))).toBe(
      false,
    );
    expect(await ledger.balance(ws)).toBeGreaterThanOrEqual(0);
    const total = await admin.query<{ s: string }>(
      "select coalesce(sum(amount),0)::text s from credit_ledger where workspace_id = $1",
      [ws],
    );
    expect(Number(total.rows[0]?.s)).toBe(await ledger.balance(ws));
  });

  it("another workspace's grant, spending and purchases never count", async () => {
    const a = await workspace(0);
    const b = await workspace(0);
    await monthly(a, "2026-01", 50);
    await monthly(b, "2026-01", 70);
    await spend(b, 70);
    expect((await expire(a, "2026-01")).expired).toBe(50);
    expect((await expire(b, "2026-01")).expired).toBe(0);
  });

  it("an expiry row cannot be edited or deleted by app_user or the superuser", async () => {
    const ws = await workspace(0);
    await monthly(ws, "2025-12", 5);
    await expire(ws, "2025-12");
    await expect(
      app.query(
        "update credit_ledger set amount = -1 where workspace_id = $1 and kind = 'period_expiry'",
        [ws],
      ),
    ).rejects.toThrow();
    await expect(
      app.query("delete from credit_ledger where workspace_id = $1 and kind = 'period_expiry'", [
        ws,
      ]),
    ).rejects.toThrow();
    await expect(
      admin.query(
        "update credit_ledger set amount = -1 where workspace_id = $1 and kind = 'period_expiry'",
        [ws],
      ),
    ).rejects.toThrow(/append-only/);
  });
});
