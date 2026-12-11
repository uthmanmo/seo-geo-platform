// @vitest-environment node
import { randomUUID } from "node:crypto";
import pg from "pg";
import {
  AuthService,
  PgAuthStore,
  PgThrottleStore,
  createAuthConfig,
  createArgon2Hasher,
  LocalListBreachedChecker,
  generateToken,
  hashToken,
} from "@seo-geo/auth";
import { createKeyring } from "@seo-geo/core/crypto";
import { createGoogleIntegrationAssembly } from "./google-integration-assembly";
import { createGoogleSavedReportService } from "./google-saved-report-service";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";

let cluster: TestCluster;
let db: TestDatabase;
let pool: pg.Pool;
let authService: AuthService;
const sessions = {
  owner: generateToken(),
  second: generateToken(),
  viewer: generateToken(),
  unknown: generateToken(),
};
const ids = {
  owner: randomUUID(),
  viewer: randomUUID(),
  ws: randomUUID(),
  site: randomUUID(),
  session: randomUUID(),
  otherSession: randomUUID(),
  viewerSession: randomUUID(),
};

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  pool = new pg.Pool({ ...db.user, max: 2 });
  const config = createAuthConfig();
  const noMail = () => Promise.reject(new Error("unexpected mail"));
  authService = new AuthService({
    store: new PgAuthStore(pool),
    throttleStore: new PgThrottleStore(pool),
    config,
    breached: new LocalListBreachedChecker(),
    hasher: createArgon2Hasher(config.argon2),
    mailer: {
      sendVerify: noMail,
      sendSignupExisting: noMail,
      sendReset: noMail,
      sendLockout: noMail,
      sendPasswordChanged: noMail,
    },
    ipHashKey: "synthetic-assembly-fixture",
  });
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into users (id, email, email_verified_at) values ($1,'o@example.test',now()), ($2,'v@example.test',now())",
      [ids.owner, ids.viewer],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','google-fixture',$2)",
      [ids.ws, ids.owner],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner'), ($1,$3,'viewer')",
      [ids.ws, ids.owner, ids.viewer],
    );
    await c.query(
      "insert into sv_sites (id, workspace_id, domain, display_name, created_by, status, verified_at) values ($1,$2,'a.example.test','A',$3,'verified',now())",
      [ids.site, ids.ws, ids.owner],
    );
    await c.query(
      "insert into sessions (id,user_id,token_hash,expires_at) values ($1,$4,$6,now()+interval '1 hour'),($2,$4,$7,now()+interval '1 hour'),($3,$5,$8,now()+interval '1 hour')",
      [
        ids.session,
        ids.otherSession,
        ids.viewerSession,
        ids.owner,
        ids.viewer,
        hashToken(sessions.owner),
        hashToken(sessions.second),
        hashToken(sessions.viewer),
      ],
    );
  });
}, 120_000);
afterAll(async () => {
  await pool.end();
  await db.drop();
  await cluster.stop();
});

const origin = "https://fixture.example.test";
const redirectUri = `${origin}/callback`;
const scope = { workspaceId: ids.ws, siteId: ids.site, provider: "gsc" };
const property = "sc-domain:a.example.test";
const token = { accessToken: "synthetic-access", refreshToken: "synthetic-refresh" };
function fixture(on = false) {
  type Options = Parameters<typeof createGoogleIntegrationAssembly>[0];
  const exchange = vi.fn<Options["provider"]["exchange"]>().mockResolvedValue({
    ...token,
    scopes: ["https://www.googleapis.com/auth/webmasters.readonly"],
  });
  const listProperties = vi
    .fn<Options["listProperties"]>()
    .mockResolvedValue([{ provider: "gsc", property, label: "Fixture" }]);
  const auth = { validateSession: vi.fn((cookie: unknown) => authService.validateSession(cookie)) };
  const run = createGoogleIntegrationAssembly({
    pool,
    auth,
    appOrigin: origin,
    redirectUri,
    keyring: createKeyring({ current: Buffer.alloc(32, 17).toString("base64") }),
    provider: { exchange },
    listProperties,
    ...(on ? { enabled: () => true } : {}),
  });
  return { run, exchange, listProperties, auth };
}
const post = (cookie: keyof typeof sessions, body?: string) =>
  new Request(`${origin}/integration`, {
    method: "POST",
    headers: {
      origin,
      cookie: `__Host-session=${sessions[cookie]}`,
      "content-type": "application/json",
    },
    ...(body === undefined ? {} : { body }),
  });
const callback = (cookie: keyof typeof sessions, state: string, path = redirectUri) =>
  new Request(`${path}?state=${state}&code=fixture`, {
    headers: { cookie: `__Host-session=${sessions[cookie]}` },
  });

describe("unmounted Google assembly against isolated PostgreSQL", () => {
  it("is dark by default and checks the host cookie, manager, tenant and site", async () => {
    const dark = fixture();
    expect((await dark.run("begin", post("owner"), scope)).status).toBe(404);
    expect(dark.auth.validateSession).not.toHaveBeenCalled();
    const { run, exchange, listProperties } = fixture(true);
    for (const cookie of ["viewer", "unknown"] as const)
      expect((await run("begin", post(cookie), scope)).status).toBe(403);
    expect((await run("begin", post("owner"), { ...scope, siteId: randomUUID() })).status).toBe(
      403,
    );
    expect(
      (await run("begin", post("owner"), { ...scope, workspaceId: randomUUID() })).status,
    ).toBe(403);
    expect(exchange).not.toHaveBeenCalled();
    expect(listProperties).not.toHaveBeenCalled();
  });
  it("uses encrypted pending and draft stores and commits once for the bound live session", async () => {
    const { run, exchange, listProperties } = fixture(true);
    const start = await run("begin", post("owner"), scope);
    expect(start.status).toBe(200);
    const { state } = (await start.json()) as { state: string };
    expect((await run("callback", callback("owner", state, `${origin}/wrong`), scope)).status).toBe(
      404,
    );
    expect((await run("callback", callback("second", state), scope)).status).toBe(409);
    expect(exchange).not.toHaveBeenCalled();
    const draft = await run("callback", callback("owner", state), scope);
    expect(draft.status).toBe(200);
    const { handle, choices } = (await draft.json()) as { handle: string; choices: unknown };
    expect(choices).toEqual([{ provider: "gsc", property, label: "Fixture" }]);
    expect(listProperties).toHaveBeenCalledWith("gsc", token);
    expect((await run("callback", callback("owner", state), scope)).status).toBe(409);
    expect(exchange).toHaveBeenCalledTimes(1);
    const input = JSON.stringify({ handle, property });
    expect((await run("select", post("second", input), scope)).status).toBe(409);
    const selected = await run("select", post("owner", input), scope);
    expect(await selected.json()).toEqual({ revision: 1 });
    expect((await run("select", post("owner", input), scope)).status).toBe(409);
    const record = await withClient(db.admin, (db) =>
      db.query<{ sealed_grant: string }>(
        "select sealed_grant from sv_google_connections where workspace_id=$1 and site_id=$2",
        [ids.ws, ids.site],
      ),
    );
    expect(record.rows[0]?.sealed_grant).toMatch(/^enc:v1:/);
    expect(record.rows[0]?.sealed_grant).not.toContain(token.accessToken);
  });
});

describe("unmounted saved Google report service", () => {
  it("projects current saved aggregates to a viewer without exposing integration metadata", async () => {
    const { run } = fixture(true);
    const begin = await run("begin", post("owner"), scope);
    const { state } = (await begin.json()) as { state: string };
    const draft = await run("callback", callback("owner", state), scope);
    const { handle } = (await draft.json()) as { handle: string };
    const selected = await run(
      "select",
      post("owner", JSON.stringify({ handle, property })),
      scope,
    );
    const { revision } = (await selected.json()) as { revision: number };
    await withClient(db.admin, (c) =>
      c.query(
        `insert into sv_google_daily_reports
      (workspace_id,site_id,provider,connection_revision,report_day,source_timezone,source_property,site_origin,site_host,filter_kind,clicks,quality,observed_at)
      values($1,$2,'gsc',$3,'2026-11-01','UTC',$4,'https://a.example.test','a.example.test','gsc_origin_page_prefix',0,'complete',now())`,
        [ids.ws, ids.site, revision, property],
      ),
    );
    const input = { ...scope, from: "2026-11-01", through: "2026-11-02" };
    const req = (cookie: keyof typeof sessions) =>
      new Request(`${origin}/reports`, {
        headers: { cookie: `__Host-session=${sessions[cookie]}` },
      });
    const auth = { validateSession: (cookie: unknown) => authService.validateSession(cookie) };
    expect(await createGoogleSavedReportService({ pool, auth })(req("viewer"), input)).toEqual({
      status: "disabled",
    });
    const read = createGoogleSavedReportService({ pool, auth, enabled: () => true });
    expect(await read(req("viewer"), input)).toEqual({
      status: "available",
      provider: "gsc",
      timezone: "UTC",
      quality: "partial",
      rows: [{ day: "2026-11-01", clicks: 0 }],
    });
    expect(await read(req("unknown"), input)).toEqual({ status: "unavailable" });
    expect(await read(req("viewer"), { ...input, siteId: randomUUID() })).toEqual({
      status: "unavailable",
    });
    expect(await read(req("viewer"), { ...input, workspaceId: randomUUID() })).toEqual({
      status: "unavailable",
    });
    expect(await read(req("viewer"), { ...input, from: "2026-11-02" })).toEqual({
      status: "no_data",
    });
  });
});
