import { WorkspaceService, createProviderInviteMailer } from "@seo-geo/tenancy";
import { loadEnv } from "@seo-geo/core";
import { getPool } from "./db-pool";
import { FileEmailProvider } from "@seo-geo/providers";

let service: WorkspaceService | undefined;

/** Process-wide workspace service, built lazily so a build or prerender never opens the database. */
export function getWorkspaceService(): WorkspaceService {
  if (service === undefined) {
    const env = loadEnv();
    service = new WorkspaceService({
      pool: getPool(),
      mailer: createProviderInviteMailer(
        new FileEmailProvider({ dir: "tmp/mail", from: env.EMAIL_FROM }),
        env.APP_URL,
      ),
    });
  }
  return service;
}
