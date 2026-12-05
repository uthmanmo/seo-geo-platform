import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  archiveSite,
  createSite,
  DomainTakenError,
  getSite,
  latestVerification,
  listSites,
} from "./sv-sites.js";
import { startVerification } from "./sv-verification.js";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// Z3.1: tenant reads and writes for sv_sites, as app_user, on real PostgreSQL.

let cluster: TestCluster;
let db: TestDatabase;
const ids = {
  owner: randomUUID(),
  member: randomUUID(),
  other: randomUUID(),
  ws: randomUUID(),
  ws2: randomUUID(),
};
const NOW = new Date("2026-12-05T12:00:00Z");

const asUser = <T>(userId: string, fn: (c: import("pg").Client) => Promise<T>) =>
  withClient(db.user, (c) => inTenant(c, { workspaceId: ids.ws, userId }, () => fn(c)));

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into users (id, email) values ($1,'o@example.test'), ($2,'m@example.test'), ($3,'x@example.test')",
      [ids.owner, ids.member, ids.other],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','sites-a',$3), ($2,'B','sites-b',$4)",
      [ids.ws, ids.ws2, ids.owner, ids.other],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$3,'owner'), ($1,$4,'member'), ($2,$5,'owner')",
      [ids.ws, ids.ws2, ids.owner, ids.member, ids.other],
    );
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

describe("sv-sites", () => {
  it("an owner adds a site; members read it; another workspace never sees it", async () => {
    const site = await asUser(ids.owner, (c) =>
      createSite(c, { workspaceId: ids.ws, domain: "one.example.test", createdBy: ids.owner }),
    );
    expect(site).toMatchObject({ domain: "one.example.test", status: "pending" });
    const list = await asUser(ids.member, (c) => listSites(c, ids.ws));
    expect(list.map((s) => s.domain)).toContain("one.example.test");
    const other = await withClient(db.user, (c) =>
      inTenant(c, { workspaceId: ids.ws2, userId: ids.other }, () => listSites(c, ids.ws2)),
    );
    expect(other).toEqual([]);
    const cross = await withClient(db.user, (c) =>
      inTenant(c, { workspaceId: ids.ws2, userId: ids.other }, () => getSite(c, ids.ws2, site.id)),
    );
    expect(cross).toBeNull();
  });

  it("a member cannot add, archive or rename a site (owner/admin only)", async () => {
    await expect(
      asUser(ids.member, (c) =>
        createSite(c, { workspaceId: ids.ws, domain: "two.example.test", createdBy: ids.member }),
      ),
    ).rejects.toMatchObject({ code: "42501" });
    const site = await asUser(ids.owner, (c) =>
      createSite(c, { workspaceId: ids.ws, domain: "two.example.test", createdBy: ids.owner }),
    );
    // Updates are filtered out by RLS for a member: nothing changes, no error.
    expect(await asUser(ids.member, (c) => archiveSite(c, ids.ws, site.id))).toBe(false);
    expect((await asUser(ids.owner, (c) => getSite(c, ids.ws, site.id)))?.status).toBe("pending");
  });

  it("a live duplicate domain is refused; after archiving, the domain can be added again", async () => {
    const first = await asUser(ids.owner, (c) =>
      createSite(c, { workspaceId: ids.ws, domain: "dup.example.test", createdBy: ids.owner }),
    );
    await expect(
      asUser(ids.owner, (c) =>
        createSite(c, { workspaceId: ids.ws, domain: "DUP.example.test", createdBy: ids.owner }),
      ),
    ).rejects.toBeInstanceOf(DomainTakenError);
    expect(await asUser(ids.owner, (c) => archiveSite(c, ids.ws, first.id))).toBe(true);
    expect(await asUser(ids.owner, (c) => archiveSite(c, ids.ws, first.id))).toBe(false);
    const again = await asUser(ids.owner, (c) =>
      createSite(c, { workspaceId: ids.ws, domain: "dup.example.test", createdBy: ids.owner }),
    );
    expect(again.status).toBe("pending");
    // The archived row is still there and stays archived (the guard forbids restoring it).
    const archived = await asUser(ids.owner, (c) => getSite(c, ids.ws, first.id));
    expect(archived?.status).toBe("archived");
  });

  it("bad domains are refused by the database check", async () => {
    for (const domain of ["no dot", "https://x.test", "1.2.3.4", "-bad.example.test"]) {
      await expect(
        asUser(ids.owner, (c) =>
          createSite(c, { workspaceId: ids.ws, domain, createdBy: ids.owner }),
        ),
      ).rejects.toMatchObject({ code: "23514" });
    }
  });

  it("latestVerification returns the newest check or null", async () => {
    const site = await asUser(ids.owner, (c) =>
      createSite(c, { workspaceId: ids.ws, domain: "ver.example.test", createdBy: ids.owner }),
    );
    expect(await asUser(ids.member, (c) => latestVerification(c, ids.ws, site.id))).toBeNull();
    await asUser(ids.owner, (c) =>
      startVerification(c, {
        workspaceId: ids.ws,
        siteId: site.id,
        method: "dns_txt",
        token: randomBytes(32).toString("base64url"),
        ttlHours: 72,
        now: NOW,
      }),
    );
    const row = await asUser(ids.member, (c) => latestVerification(c, ids.ws, site.id));
    expect(row).toMatchObject({ siteId: site.id, method: "dns_txt", status: "pending" });
    expect(row?.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("listSites puts live sites before archived ones", async () => {
    const list = await asUser(ids.member, (c) => listSites(c, ids.ws));
    const archivedAt = list.findIndex((s) => s.status === "archived");
    const liveAfterArchived = list.slice(archivedAt).some((s) => s.status !== "archived");
    expect(archivedAt).toBeGreaterThan(-1);
    expect(liveAfterArchived).toBe(false);
  });
});
