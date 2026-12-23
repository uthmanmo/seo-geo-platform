import pg from "pg";
import { describe, expect, it } from "vitest";
import { createLogger } from "@seo-geo/core";
import { healthz, readyz } from "./health";

function logs() {
  const lines: string[] = [];
  return { lines, log: createLogger({ sink: (l) => lines.push(l) }) };
}

describe("healthz", () => {
  it("is 200 and never cached", async () => {
    const res = healthz();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ status: "ok" });
  });
});

describe("readyz", () => {
  it("is 200 when the database answers", async () => {
    const { log } = logs();
    const res = await readyz(() => Promise.resolve(), log);
    expect(res.status).toBe(200);
    expect(res.headers.has("x-request-id")).toBe(false);
    expect(await res.json()).toEqual({ status: "ready" });
  });

  it("is 503 when the database is down, with a fixed body and a reason code", async () => {
    const { lines, log } = logs();
    const res = await readyz(
      () => Promise.reject(new Error("connect failed postgres://app:s3cr3t@db:5432/x")),
      log,
    );
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ status: "unavailable" });
    expect(text).not.toMatch(/postgres|s3cr3t|connect/);
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toContain("s3cr3t");
    expect(JSON.parse(lines[0] ?? "{}")).toMatchObject({
      msg: "readiness check failed",
      reason: "probe_failed",
      request_id: res.headers.get("x-request-id"),
    });
    expect(JSON.parse(lines[0] ?? "{}")).not.toHaveProperty("error");
  });

  it("is 503 when the database does not answer in time", async () => {
    const { lines, log } = logs();
    const res = await readyz(() => new Promise<void>(() => undefined), log, 20);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "unavailable" });
    expect(lines).toHaveLength(1);
    expect(res.headers.get("x-request-id")).toMatch(/^[a-f0-9-]{36}$/);
    expect(JSON.parse(lines[0] ?? "{}")).toMatchObject({
      reason: "probe_timeout",
      request_id: res.headers.get("x-request-id"),
    });
  });

  it("issues a distinct reference for each concurrent failure", async () => {
    const { lines, log } = logs();
    const reject = () => Promise.reject(new Error("synthetic unavailable"));
    const replies = await Promise.all([readyz(reject, log), readyz(reject, log)]);
    const ids = replies.map((reply) => reply.headers.get("x-request-id"));
    expect(ids[0]).toMatch(/^[a-f0-9-]{36}$/);
    expect(ids[1]).toMatch(/^[a-f0-9-]{36}$/);
    expect(new Set(ids).size).toBe(2);
    expect(lines).toHaveLength(2);
    expect(
      lines.map((line) => (JSON.parse(line) as { request_id: string }).request_id).sort(),
    ).toEqual(ids.sort());
  });

  it("preserves the 503 response when the local log sink is not writable", async () => {
    const log = createLogger({
      sink: () => {
        throw new Error("synthetic sink failure");
      },
    });
    const res = await readyz(() => Promise.reject(new Error("synthetic unavailable")), log);
    expect(res.status).toBe(503);
    expect(res.headers.get("x-request-id")).toBeTruthy();
    expect(await res.json()).toEqual({ status: "unavailable" });
  });

  it("is 503 against a real pool whose database refuses the connection", async () => {
    const { lines, log } = logs();
    const pool = new pg.Pool({
      connectionString: "postgres://nobody:pw-fixture@127.0.0.1:1/none", // secret-scan:allow fake test fixture
      connectionTimeoutMillis: 500,
    });
    try {
      const res = await readyz(async () => {
        await pool.query("select 1");
      }, log);
      expect(res.status).toBe(503);
      expect(lines.join("")).not.toContain("pw-fixture");
    } finally {
      await pool.end();
    }
  });
});
