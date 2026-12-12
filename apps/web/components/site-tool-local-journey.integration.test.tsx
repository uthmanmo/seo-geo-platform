import { randomUUID } from "node:crypto";
import { createMigratedDatabase, startTestCluster, withClient } from "@seo-geo/db/test-db";
import pg from "pg";
import {
  AuthService,
  InMemoryThrottleStore,
  LocalListBreachedChecker,
  PgAuthStore,
  createArgon2Hasher,
  createAuthConfig,
  generateToken,
  hashToken,
} from "@seo-geo/auth";
import { expect, it, vi } from "vitest";
import { createSchemaPreviewService as createService } from "../lib/schema-preview-service";
import { createCustomerSitemapService } from "../lib/customer-sitemap-service";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { translate } from "@seo-geo/i18n";
import { SchemaPreviewForm, schemaPreviewLabelKeys } from "./schema-preview-form";
import { CustomerSitemapForm, sitemapLabels } from "./customer-sitemap-form";

it("joins both staged forms to the tenant services using an isolated database", async () => {
  const cluster = await startTestCluster();
  try {
    const db = await createMigratedDatabase(cluster);
    try {
      const [workspaceId, siteId, buyer, other, otherSite, pending, stranger] = Array.from(
        { length: 7 },
        () => randomUUID(),
      ) as [string, string, string, string, string, string, string];
      await withClient(db.admin, async (c) => {
        await c.query(
          "insert into users(id,email,email_verified_at) values($1,'schema@example.test',now()),($2,'stranger@example.test',now())",
          [buyer, stranger],
        );
        await c.query(
          "insert into workspaces(id,name,slug,created_by) values($1,'One','schema-a',$3),($2,'Two','schema-b',$4)",
          [workspaceId, other, buyer, stranger],
        );
        await c.query(
          "insert into memberships(workspace_id,user_id,role) values($1,$2,'viewer'),($3,$4,'owner')",
          [workspaceId, buyer, other, stranger],
        );
        await c.query(
          "insert into sv_sites(id,workspace_id,domain,display_name,status,verified_at,created_by) values($1,$2,'example.test','One','verified',now(),$3),($4,$5,'other.test','Other','verified',now(),$6),($7,$2,'pending.test','Pending','pending',null,$3)",
          [siteId, workspaceId, buyer, otherSite, other, stranger, pending],
        );
      });
      const pool = new pg.Pool({ ...db.user, max: 1 });
      try {
        const store = new PgAuthStore(pool);
        const refuseMail = () => Promise.reject(new Error("This test must not send email"));
        const auth = new AuthService({
          store,
          config: createAuthConfig(),
          hasher: createArgon2Hasher({ memoryCostKiB: 1024, timeCost: 1, parallelism: 1 }),
          breached: new LocalListBreachedChecker(),
          throttleStore: new InMemoryThrottleStore(),
          ipHashKey: "fixture-only-key",
          mailer: {
            sendVerify: refuseMail,
            sendSignupExisting: refuseMail,
            sendReset: refuseMail,
            sendLockout: refuseMail,
            sendPasswordChanged: refuseMail,
          },
        });
        const sessionRequest = async () => {
          const token = generateToken();
          await store.createSession({
            userId: buyer,
            tokenHash: hashToken(token),
            userAgent: null,
            ipHash: null,
            expiresAt: new Date(Date.now() + 60_000),
          });
          return {
            token,
            request: new Request("https://rasad.example.test/internal-test", {
              headers: { cookie: `__Host-session=${token}` },
            }),
          };
        };
        const first = await sessionRequest();
        let request = first.request;
        const scope = { workspaceId, siteId };
        const schemaPreview = createService({
          pool,
          auth,
          enabledForTests: () => true,
        });
        const sitemap = createCustomerSitemapService({
          pool,
          auth,
          enabledForTests: () => true,
        });
        const schemaCopy = Object.fromEntries(
          schemaPreviewLabelKeys.map((key) => [key, translate("ar", `schema.${key}`)]),
        ) as Parameters<typeof SchemaPreviewForm>[0]["labels"];
        const sitemapCopy = Object.fromEntries(
          sitemapLabels.map((key) => [key, translate("en", `sitemapTool.${key}`)]),
        ) as Parameters<typeof CustomerSitemapForm>[0]["labels"];
        const schema = render(
          <SchemaPreviewForm
            labels={schemaCopy}
            direction="rtl"
            preview={(input) => schemaPreview(request, { ...scope, ...input })}
          />,
        );
        fireEvent.change(screen.getByLabelText(schemaCopy.preset), {
          target: { value: "Organization" },
        });
        fireEvent.change(screen.getByLabelText(schemaCopy.page), {
          target: { value: "https://example.test/" },
        });
        fireEvent.change(screen.getByLabelText(schemaCopy.orgName), {
          target: { value: "مؤسسة افتراضية" },
        });
        fireEvent.change(screen.getByLabelText(schemaCopy.orgUrl), {
          target: { value: "https://example.test/" },
        });
        fireEvent.click(screen.getByLabelText(schemaCopy.confirm));
        fireEvent.click(screen.getByRole("button", { name: schemaCopy.generate }));
        const ready = await screen.findByRole("region", { name: schemaCopy.preview });
        const markup = ready.querySelector("pre")?.textContent;
        expect(JSON.parse(markup ?? "null") as unknown).toMatchObject({
          "@type": "Organization",
          name: "مؤسسة افتراضية",
        });
        schema.unmount();

        let outcome: Awaited<ReturnType<typeof sitemap.download>> | undefined;
        const view = render(
          <CustomerSitemapForm
            labels={sitemapCopy}
            dir="ltr"
            actions={{
              preview: (input) => sitemap.preview(request, { ...scope, ...input }),
              download: async (input, review) => {
                outcome = await sitemap.download(request, { ...scope, ...input }, review);
                return outcome;
              },
            }}
          />,
        );
        fireEvent.change(screen.getByLabelText(sitemapCopy.urls), {
          target: { value: "https://example.test/about\nhttps://other.test/" },
        });
        fireEvent.click(screen.getByLabelText(sitemapCopy.reviewed));
        fireEvent.click(screen.getByRole("button", { name: sitemapCopy.preview }));
        const download = await screen.findByRole("button", { name: sitemapCopy.download });
        expect(screen.getByText("https://example.test/about")).toBeInTheDocument();
        expect(screen.queryByText("https://other.test/")).toBeNull();
        const objectUrl = vi.fn(() => "blob:synthetic-download");
        const revoke = vi.fn();
        // JSDOM lacks the object URL methods. Substitute only the browser output sink, not the service.
        class DownloadTestUrl extends URL {
          static override createObjectURL = objectUrl;
          static override revokeObjectURL = revoke;
        }
        const click = vi
          .spyOn(HTMLAnchorElement.prototype, "click")
          .mockImplementation(() => undefined);
        vi.stubGlobal("URL", DownloadTestUrl);
        try {
          fireEvent.click(download);
          await waitFor(() => {
            expect(click).toHaveBeenCalledOnce();
          });
          expect(outcome).toMatchObject({ status: "download_ready", filename: "sitemap.xml" });
          expect(outcome).toHaveProperty(
            "xml",
            expect.stringContaining("https://example.test/about"),
          );
          await auth.logout(first.token);
          await expect(
            schemaPreview(request, {
              ...scope,
              page: "https://example.test/",
              confirmedVisibleContent: true,
              facts: { kind: "Organization", name: "Fictional", url: "https://example.test/" },
            }),
          ).resolves.toEqual({ status: "unavailable" });
          fireEvent.click(download);
          await screen.findByRole("alert");
          expect(outcome).toEqual({ status: "unavailable" });
          expect(click).toHaveBeenCalledOnce();
          expect(screen.queryByRole("button", { name: sitemapCopy.download })).toBeNull();
          request = (await sessionRequest()).request;
          fireEvent.click(screen.getByLabelText(sitemapCopy.reviewed));
          fireEvent.click(screen.getByRole("button", { name: sitemapCopy.preview }));
          const renewedDownload = await screen.findByRole("button", { name: sitemapCopy.download });
          await withClient(db.admin, (c) =>
            c.query("update sv_sites set status='archived',archived_at=now() where id=$1", [
              siteId,
            ]),
          );
          fireEvent.click(renewedDownload);
          await screen.findByRole("alert");
          expect(outcome).toEqual({ status: "unavailable" });
          expect(click).toHaveBeenCalledOnce();
          expect(screen.queryByRole("button", { name: sitemapCopy.download })).toBeNull();
          await waitFor(
            () => {
              expect(revoke).toHaveBeenCalledOnce();
            },
            { timeout: 2000 },
          );
        } finally {
          click.mockRestore();
          vi.unstubAllGlobals();
        }
        view.unmount();
      } finally {
        await pool.end();
      }
    } finally {
      await db.drop();
    }
  } finally {
    await cluster.stop();
  }
}, 120_000);
