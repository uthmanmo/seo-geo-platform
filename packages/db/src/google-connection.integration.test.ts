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
      "insert into sv_sites (id,workspace_id,domain,display_name,status,verified_at,created_by) values ($1,$2,'example.test','Site','verified',now(),$3)",
      [site, workspace, actor],
    );
  });
}, 120_000);
afterAll(async () => {
  await db?.drop();
  await cluster?.stop();
});

const insert = (provider: "gsc" | "ga4", property: string, host = "example.test") =>
  withClient(database().user, (c) =>
    inTenant(c, ctx, () =>
      c.query(
        `insert into sv_google_connections (workspace_id,site_id,provider,property_ref,origin,host_filter,sealed_grant,changed_by)
   values ($1,$2,$3,$4,'https://example.test',$5,$6,$7)`,
        [workspace, site, provider, property, host, encryptedFixture, actor],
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
    await expect(insert("gsc", "sc-domain:other.test")).rejects.toMatchObject({ code: "23514" });
    await expect(insert("ga4", "properties/12", "other.test")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(insert("ga4", "accounts/123")).rejects.toMatchObject({ code: "23514" });
  });

  it("only accepts the next revision and records disconnect without deleting the row", async () => {
    await insert("ga4", "properties/123");
    const disconnect = (revision: number) =>
      withClient(database().user, (c) =>
        inTenant(c, ctx, () =>
          c.query(
            `update sv_google_connections set revision=$1,status='disconnected',changed_by=$2
       where workspace_id=$3 and site_id=$4 and provider='ga4' returning revision,status`,
            [revision, actor, workspace, site],
          ),
        ),
      );
    await expect(
      withClient(database().user, (c) =>
        inTenant(c, ctx, () =>
          c.query(
            `update sv_google_connections set property_ref='properties/999',revision=2,status='disconnected' where provider='ga4'`,
          ),
        ),
      ),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(disconnect(5)).rejects.toMatchObject({ code: "23514" });
    expect((await disconnect(2)).rows).toEqual([{ revision: 2, status: "disconnected" }]);
    await expect(disconnect(2)).rejects.toMatchObject({ code: "23514" });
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
          storeGoogleSelection(c, selected, expected, actor, encryptedFixture),
        ),
      );
    const initial = await Promise.all([run(0), run(0)]);
    expect(initial.filter((value) => value !== null)).toEqual([1]);
    expect(await run(4)).toBeNull();
    const results = await Promise.all([run(1), run(1)]);
    expect(results.filter((value) => value !== null)).toEqual([2]);
    const disconnect = (expected: number) =>
      withClient(database().user, (c) =>
        inTenant(c, ctx, () => markGoogleDisconnected(c, selected, expected, actor)),
      );
    expect(await disconnect(1)).toBeNull();
    expect(await disconnect(2)).toBe(3);
    expect(await disconnect(3)).toBeNull();
    expect(await run(2)).toBeNull();
  });
});
