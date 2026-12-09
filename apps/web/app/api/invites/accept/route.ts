import { loadEnv } from "@seo-geo/core";
import { getAuthServer } from "../../../../lib/auth-service";
import { handleInviteAccept } from "../../../../lib/invite-accept";
import { logger } from "../../../../lib/logger";
import { RULES, withinLimit } from "../../../../lib/rate-limits";
import { readSessionToken } from "../../../../lib/settings-data";
import { getWorkspaceService } from "../../../../lib/tenancy-service";

export async function POST(request: Request): Promise<Response> {
  return handleInviteAccept(request, {
    appOrigin: new URL(loadEnv().APP_URL).origin,
    readUserId: async () => {
      const token = await readSessionToken();
      if (token === undefined) return null;
      const session = await getAuthServer().service.validateSession(token);
      return session?.userId ?? null;
    },
    withinLimit: (userId) => withinLimit(RULES.inviteAccept, userId),
    accept: (userId, token) => getWorkspaceService().acceptInvite(userId, token),
    logFailure: (name) => {
      logger.error("invite.accept.failed", { error: name });
    },
  });
}
