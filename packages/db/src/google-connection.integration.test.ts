import { writeGoogleSnapshotFixture } from "./google-snapshot-writer.fixture.js";
import { readGoogleDailyReportWindow } from "./google-daily-report-store.js";
import { readGoogleConnectionStatus } from "./google-connection-status.js";
import { randomUUID } from "node:crypto";
import { storeGoogleSelection, markGoogleDisconnected } from "./google-selection.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

const actor = randomUUID();
const viewer = randomUUID();
const outsider = randomUUID();
const workspace = randomUUID();
const other = randomUUID();
const site = randomUUID();
const session = randomUUID();
const ctx = { userId: actor, workspaceId: workspace };
const encryptedFixture = "enc:v1:11111111:opaque-fixture:opaque-token-blob";
let cluster: TestCluster | undefined;
let db: TestDatabase | undefined;
function database() {
  if (db === undefined) throw new Error("test database not initialized");
  return db;
}

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into users (id,email) values ($1,'owner@example.test'),($2,'viewer@example.test'),($3,'outsider@example.test')",
      [actor, viewer, outsider],
    );
    await c.query(
      "insert into workspaces (id,name,slug,created_by) values ($1,'W','tenant-a',$3),($2,'Other','tenant-b',$4)",
      [workspace, other, actor, outsider],
    );
    await c.query(
      "insert into memberships (workspace_id,user_id,role) values ($1,$3,'owner'),($1,$4,'viewer'),($2,$5,'owner')",
      [workspace, other, actor, viewer, outsider],
    );
    await c.query(
      "insert into sessions (id,user_id,token_hash,expires_at) values ($1,$2,'guarded-test-hash',now()+interval '1 hour')",
      [session, actor],
    );
    await c.query(
      "insert into sv_sites (id,workspace_id,domain,display_name,status,verified_at,created_by) values ($1,$2,'example.test','Site','verified',now(),$3)",
      [site, workspace, actor],
    );
  });
}, 120_000);
afterAll(async () => {
  await db?.drop();
  await cluster?.stop();
});

const insert = (provider: "gsc" | "ga4", property: string, host = "example.test", revision = 0) =>
  withClient(database().user, (c) =>
    inTenant(c, ctx, () =>
      storeGoogleSelection(
        c,
        {
          workspaceId: workspace,
          siteId: site,
          provider,
          property,
          origin: "https://example.test",
          hostFilter: host,
        },
        revision,
        actor,
        encryptedFixture,
        session,
        Date.now() + 240_000,
      ),
    ),
  );

describe("Google connection storage source", () => {
  it("keeps selected property and encrypted grant private under the non-superuser role", async () => {
    await insert("gsc", "sc-domain:example.test");
    for (const excluded of [
      { workspaceId: workspace, userId: viewer },
      { workspaceId: other, userId: outsider },
      { workspaceId: workspace },
      { workspaceId: workspace, userId: outsider },
    ]) {
      await withClient(database().user, (c) =>
        inTenant(c, excluded, async () => {
          expect((await c.query("select sealed_grant from sv_google_connections")).rowCount).toBe(
            0,
          );
        }),
      );
    }
    await withClient(database().user, (c) =>
      inTenant(c, ctx, async () => {
        expect((await c.query("select sealed_grant from sv_google_connections")).rows).toEqual([
          { sealed_grant: encryptedFixture },
        ]);
        await expect(
          c.query("delete from sv_google_connections where site_id=$1", [site]),
        ).rejects.toMatchObject({ code: "42501" });
      }),
    );
  });

  it("rejects mismatched Google property and unverified host bindings", async () => {
    await expect(insert("gsc", "sc-domain:other.test", "example.test", 1)).rejects.toMatchObject({
      code: "23514",
    });
    await expect(insert("ga4", "properties/12", "other.test")).resolves.toBeNull();
    await expect(insert("ga4", "accounts/123")).rejects.toMatchObject({ code: "23514" });
  });

  it("inserts fixture snapshots once, rejects changes atomically, and refuses stale connections", async () => {
    const target = randomUUID();
    await withClient(database().admin, (c) =>
      c.query(
        "insert into sv_sites (id,workspace_id,domain,display_name,status,verified_at,created_by) values ($1,$2,'writer.test','Writer','verified',now(),$3)",
        [target, workspace, actor],
      ),
    );
    const selected = {
      workspaceId: workspace,
      siteId: target,
      provider: "gsc",
      property: "sc-domain:writer.test",
      origin: "https://writer.test",
      hostFilter: "writer.test",
    } as const;
    await withClient(database().user, (c) =>
      inTenant(c, ctx, () =>
        storeGoogleSelection(
          c,
          selected,
          0,
          actor,
          encryptedFixture,
          session,
          Date.now() + 220_000,
        ),
      ),
    );
    const input = {
      ...selected,
      status: "candidate",
      revision: 1,
      filter: { kind: "gsc_origin_page_prefix", value: "https://writer.test/" },
      timezone: "UTC",
      rows: [{ day: "2026-11-20", quality: "complete", clicks: 0 }],
    } as const;
    const write = (candidate: Parameters<typeof writeGoogleSnapshotFixture>[1] = input) =>
      writeGoogleSnapshotFixture(database(), candidate);
    await expect(
      write({ ...input, filter: { ...input.filter, value: "https://wrong.test/" } }),
    ).resolves.toEqual({ status: "stale_binding" });
    await expect(write({ ...input, revision: 2 })).resolves.toEqual({ status: "stale_binding" });
    const concurrent = await Promise.all([write(), write()]);
    expect(concurrent.map((r) => (r.status === "accepted" ? r.inserted : -1)).sort()).toEqual([
      0, 1,
    ]);
    const second = { day: "2026-11-21", quality: "complete", clicks: 7 } as const;
    await expect(
      write({ ...input, rows: [second, { ...input.rows[0], clicks: null }] }),
    ).resolves.toEqual({ status: "conflict" });
    await expect(write({ ...input, rows: [second] })).resolves.toEqual({
      status: "accepted",
      inserted: 1,
    });
    await withClient(database().user, (c) =>
      inTenant(c, ctx, () => markGoogleDisconnected(c, selected, 1, actor, session)),
    );
    await expect(write()).resolves.toEqual({ status: "stale_binding" });
  });
  it("shows aggregate rows only to an active tenant member on the current connection", async () => {
    const viewerSession = randomUUID();
    await withClient(database().admin, async (c) => {
      await c.query(
        "insert into sessions (id,user_id,token_hash,expires_at) values ($1,$2,'report-viewer-fixture',now()+interval '1 hour')",
        [viewerSession, viewer],
      );
      const seed = `insert into sv_google_daily_reports (workspace_id,site_id,provider,connection_revision,report_day,source_timezone,source_property,site_origin,site_host,filter_kind,clicks,quality,observed_at)
        values ($1,$2,'gsc',$3,'2026-11-01','UTC',$4,'https://example.test','example.test','gsc_origin_page_prefix',$5,'partial',now())`;
      for (const [revision, property, clicks] of [
        [1, "sc-domain:example.test", 0],
        [2, "sc-domain:example.test", 10],
        [1, "https://example.test/", null],
      ] as const) {
        if (property.startsWith("https")) {
          await c.query(seed.replace("2026-11-01", "2026-11-02"), [
            workspace,
            site,
            revision,
            property,
            clicks,
          ]);
        } else await c.query(seed, [workspace, site, revision, property, clicks]);
      }
      await expect(
        c.query(seed, [workspace, site, 3, "sc-domain:example.test", -1]),
      ).rejects.toMatchObject({ code: "23514" });
    });
    const read = (workspaceId: string, userId: string, sessionId?: string) =>
      withClient(database().user, (c) =>
        inTenant(c, { workspaceId, userId }, async () => {
          if (sessionId)
            await c.query("select set_config('app.google_session_id',$1,true)", [sessionId]);
          return (
            await c.query<{ clicks: string | null }>(
              "select clicks from sv_google_daily_reports order by report_day",
            )
          ).rows;
        }),
      );
    expect(await read(workspace, viewer, viewerSession)).toEqual([{ clicks: "0" }]);
    expect(await read(workspace, viewer)).toEqual([]);
    expect(await read(workspace, viewer, session)).toEqual([]);
    expect(await read(other, viewer, viewerSession)).toEqual([]);
    const query = {
      workspaceId: workspace,
      siteId: site,
      provider: "gsc",
      sessionId: viewerSession,
      revision: 1,
      from: "2026-11-01",
      through: "2026-11-02",
    } as const;
    const windowRead = (input = query) =>
      withClient(database().user, (c) =>
        inTenant(c, { workspaceId: workspace, userId: viewer }, () =>
          readGoogleDailyReportWindow(c, input),
        ),
      );
    expect(await windowRead()).toEqual({
      status: "available",
      timezone: "UTC",
      quality: "partial",
      rows: [{ day: "2026-11-01", primary: 0, keyEvents: null }],
    });
    expect(
      await withClient(database().user, (c) =>
        inTenant(c, { workspaceId: workspace, userId: viewer }, () =>
          readGoogleDailyReportWindow(c, { ...query, revision: 2 }),
        ),
      ),
    ).toEqual({ status: "no_data" });
    expect(
      await withClient(database().user, (c) =>
        inTenant(c, { workspaceId: workspace, userId: viewer }, () =>
          readGoogleDailyReportWindow(c, { ...query, through: "2026-12-15" }),
        ),
      ),
    ).toEqual({ status: "invalid_window" });
    await withClient(database().user, async (c) => {
      expect((await c.query("select clicks from sv_google_daily_reports")).rows).toEqual([]);
      const result = await c.query<{ write: boolean; property: boolean }>(
        "select has_table_privilege(current_user,'sv_google_daily_reports','INSERT,UPDATE,DELETE,TRUNCATE') as write, has_column_privilege(current_user,'sv_google_daily_reports','source_property','SELECT') as property",
      );
      expect(result.rows).toEqual([{ write: false, property: false }]);
    });
  });
  it("exposes only status and revision for the actor's active managed verified site", async () => {
    const scope = {
      workspaceId: workspace,
      siteId: site,
      provider: "gsc",
      sessionId: session,
    } as const;
    const read = (
      overrides: Partial<Parameters<typeof readGoogleConnectionStatus>[1]> = {},
      context: { workspaceId?: string; userId?: string } = ctx,
    ) =>
      withClient(database().user, (c) =>
        inTenant(c, context, () => readGoogleConnectionStatus(c, { ...scope, ...overrides })),
      );
    expect(await read()).toEqual({ status: "connected", revision: 1 });
    expect(await read({ provider: "ga4" })).toEqual({ status: "not_connected", revision: 0 });
    expect(await read({ sessionId: randomUUID() })).toBeNull();
    expect(await read({ siteId: randomUUID() })).toBeNull();
    expect(await read({}, { workspaceId: workspace, userId: viewer })).toBeNull();
    expect(await read({}, { workspaceId: other, userId: outsider })).toBeNull();
    expect(await read({}, { workspaceId: workspace })).toBeNull();
  });
  it("only accepts the next revision and records disconnect without deleting the row", async () => {
    await insert("ga4", "properties/123");
    const scope = { workspaceId: workspace, siteId: site, provider: "ga4" } as const;
    const disconnect = (revision: number, sessionId = session, identity = ctx) =>
      withClient(database().user, (c) =>
        inTenant(c, identity, () =>
          markGoogleDisconnected(c, scope, revision, identity.userId, sessionId),
        ),
      );
    await expect(
      withClient(database().user, (c) =>
        inTenant(c, ctx, () =>
          c.query(
            "update sv_google_connections set status='disconnected', revision=revision+1 where provider='ga4'",
          ),
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(disconnect(5)).resolves.toBeNull();
    await expect(disconnect(1, randomUUID())).resolves.toBeNull();
    await expect(
      disconnect(1, session, { workspaceId: workspace, userId: viewer }),
    ).resolves.toBeNull();
    await expect(
      disconnect(1, session, { workspaceId: other, userId: outsider }),
    ).resolves.toBeNull();
    const attempts = await Promise.all([disconnect(1), disconnect(1)]);
    expect(attempts.filter((r) => r !== null)).toEqual([2]);
    const stored = await withClient(database().admin, (c) =>
      c.query<{ property_ref: string; sealed_grant: string }>(
        "select property_ref,sealed_grant from sv_google_connections where workspace_id=$1 and site_id=$2 and provider='ga4'",
        [workspace, site],
      ),
    );
    expect(stored.rows).toEqual([
      { property_ref: "properties/123", sealed_grant: encryptedFixture },
    ]);
    expect(
      await withClient(database().user, (c) =>
        inTenant(c, ctx, () =>
          readGoogleConnectionStatus(c, {
            workspaceId: workspace,
            siteId: site,
            provider: "ga4",
            sessionId: session,
          }),
        ),
      ),
    ).toEqual({ status: "disconnected", revision: 2 });
    await expect(disconnect(2)).resolves.toBeNull();
  });
  it("rejects stale sessions, stale tickets, browser origins, and direct connection writes", async () => {
    const selected = {
      workspaceId: workspace,
      siteId: site,
      provider: "ga4",
      property: "properties/123",
      origin: "https://example.test",
      hostFilter: "example.test",
    } as const;
    const run = (
      identity: { workspaceId: string; userId: string },
      args: { sessionId?: string; deadline?: number; origin?: string; changedBy?: string },
    ) =>
      withClient(database().user, (c) =>
        inTenant(c, identity, () =>
          storeGoogleSelection(
            c,
            { ...selected, origin: args.origin ?? selected.origin },
            2,
            args.changedBy ?? actor,
            encryptedFixture,
            args.sessionId ?? session,
            args.deadline ?? Date.now() + 240_000,
          ),
        ),
      );
    await expect(run(ctx, { sessionId: randomUUID() })).resolves.toBeNull();
    await expect(run(ctx, { deadline: Date.now() - 1 })).resolves.toBeNull();
    await expect(run(ctx, { deadline: Date.now() + 360_000 })).resolves.toBeNull();
    await expect(run(ctx, { origin: "http://example.test" })).resolves.toBeNull();
    await expect(run(ctx, { changedBy: viewer })).resolves.toBeNull();
    await expect(
      run({ workspaceId: workspace, userId: viewer }, { changedBy: viewer }),
    ).resolves.toBeNull();
    const dead = randomUUID();
    await withClient(database().admin, (c) =>
      c.query(
        "insert into sessions (id,user_id,token_hash,expires_at,revoked_at) values ($1,$2,'revoked-guard-test',now()+interval '1 hour',now())",
        [dead, actor],
      ),
    );
    await expect(run(ctx, { sessionId: dead })).resolves.toBeNull();
    await expect(
      withClient(database().user, (c) =>
        inTenant(c, ctx, () =>
          c.query(
            "update sv_google_connections set status='connected',revision=revision+1 where provider='ga4'",
          ),
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" });
  });
  it("checks the ticket deadline after waiting on the verified site lock", async () => {
    const heldSite = randomUUID();
    const selected = {
      workspaceId: workspace,
      siteId: heldSite,
      provider: "gsc",
      property: "sc-domain:deadline.test",
      origin: "https://deadline.test",
      hostFilter: "deadline.test",
    } as const;
    await withClient(database().admin, (c) =>
      c.query(
        "insert into sv_sites (id,workspace_id,domain,display_name,status,verified_at,created_by) values ($1,$2,'deadline.test','Deadline','verified',now(),$3)",
        [heldSite, workspace, actor],
      ),
    );
    await withClient(database().user, (c) =>
      inTenant(c, ctx, async () => {
        await withClient(database().admin, async (locker) => {
          await locker.query("begin");
          try {
            await locker.query("select 1 from sv_sites where id=$1 for no key update", [heldSite]);
            const started = await c.query<{ pid: number; deadline: Date }>(
              "select pg_backend_pid() as pid, clock_timestamp()+interval '500 milliseconds' as deadline",
            );
            const timing = started.rows[0];
            if (!timing) throw new Error("missing test clock");
            const attempt = storeGoogleSelection(
              c,
              selected,
              0,
              actor,
              encryptedFixture,
              session,
              timing.deadline.getTime(),
            );
            const wait = await locker.query<{ locked: boolean }>(
              "select coalesce(cardinality(pg_blocking_pids($1)),0)>0 as locked from pg_sleep(0.15)",
              [timing.pid],
            );
            await locker.query(
              "select pg_sleep(greatest(0,extract(epoch from $1::timestamptz-clock_timestamp()))+0.03)",
              [timing.deadline],
            );
            await locker.query("commit");
            expect(await attempt).toBeNull();
            expect(wait.rows[0]?.locked).toBe(true);
          } finally {
            await locker.query("rollback");
          }
        });
      }),
    );
  });
  it("keeps compare-and-swap selection/disconnect writes single across concurrent calls", async () => {
    const separateSite = randomUUID();
    await withClient(database().admin, (c) =>
      c.query(
        "insert into sv_sites (id,workspace_id,domain,display_name,status,verified_at,created_by) values ($1,$2,'isolated.test','Isolated','verified',now(),$3)",
        [separateSite, workspace, actor],
      ),
    );
    const selected = {
      workspaceId: workspace,
      siteId: separateSite,
      provider: "gsc",
      property: "https://isolated.test/",
      origin: "https://isolated.test",
      hostFilter: "isolated.test",
    } as const;
    const run = (expected: number) =>
      withClient(database().user, (c) =>
        inTenant(c, ctx, () =>
          storeGoogleSelection(
            c,
            selected,
            expected,
            actor,
            encryptedFixture,
            session,
            Date.now() + 240_000,
          ),
        ),
      );
    const initial = await Promise.all([run(0), run(0)]);
    expect(initial.filter((value) => value !== null)).toEqual([1]);
    expect(await run(4)).toBeNull();
    const results = await Promise.all([run(1), run(1)]);
    expect(results.filter((value) => value !== null)).toEqual([2]);
    const disconnect = (expected: number) =>
      withClient(database().user, (c) =>
        inTenant(c, ctx, () => markGoogleDisconnected(c, selected, expected, actor, session)),
      );
    expect(await disconnect(1)).toBeNull();
    expect(await disconnect(2)).toBe(3);
    expect(await disconnect(3)).toBeNull();
    expect(await run(2)).toBeNull();
  });
});
