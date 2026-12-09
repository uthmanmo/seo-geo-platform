import { describe, expect, it, vi, type Mock } from "vitest";
import { handleInviteAccept, type InviteAcceptDeps } from "./invite-accept";

const ORIGIN = "https://app.example.test";
const TOKEN = "a".repeat(43);

type Deps = InviteAcceptDeps & { acceptMock: Mock<InviteAcceptDeps["accept"]> };

function deps(overrides: Partial<InviteAcceptDeps> = {}): Deps {
  const acceptMock = vi.fn<InviteAcceptDeps["accept"]>();
  acceptMock.mockResolvedValue({ workspaceId: "ws-1", role: "editor" });
  return {
    acceptMock,
    appOrigin: ORIGIN,
    readUserId: () => Promise.resolve("user-1"),
    withinLimit: () => Promise.resolve(true),
    accept: (userId, token) => acceptMock(userId, token),
    ...overrides,
  };
}

function req(body: unknown, headers: Record<string, string> = {}, raw?: string): Request {
  return new Request(`${ORIGIN}/api/invites/accept`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", ...headers },
    body: raw ?? JSON.stringify(body),
  });
}

describe("handleInviteAccept", () => {
  it("joins the workspace for a signed-in user and says so", async () => {
    const d = deps();
    const res = await handleInviteAccept(req({ token: TOKEN }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ workspaceId: "ws-1", role: "editor" });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(d.acceptMock).toHaveBeenCalledWith("user-1", TOKEN);
  });

  it("refuses a missing or foreign origin before reading anything", async () => {
    const d = deps();
    for (const origin of [undefined, "https://evil.example", `${ORIGIN}.evil.example`]) {
      const r = new Request(`${ORIGIN}/api/invites/accept`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(origin ? { origin } : {}) },
        body: JSON.stringify({ token: TOKEN }),
      });
      expect((await handleInviteAccept(r, d)).status).toBe(403);
    }
    expect(d.acceptMock).not.toHaveBeenCalled();
  });

  it("refuses a non-JSON, oversized, malformed or token-less body", async () => {
    const d = deps();
    expect((await handleInviteAccept(req({}, { "content-type": "text/plain" }), d)).status).toBe(
      415,
    );
    expect((await handleInviteAccept(req(null, {}, "x".repeat(3000)), d)).status).toBe(413);
    expect((await handleInviteAccept(req(null, {}, "{not json"), d)).status).toBe(400);
    expect((await handleInviteAccept(req({ token: 5 }), d)).status).toBe(400);
    expect((await handleInviteAccept(req({}), d)).status).toBe(400);
    expect((await handleInviteAccept(req(null, {}, "null"), d)).status).toBe(400);
    expect(d.acceptMock).not.toHaveBeenCalled();
  });

  it("needs a session, and takes the user from the session, never from the body", async () => {
    const none = deps({ readUserId: () => Promise.resolve(null) });
    expect((await handleInviteAccept(req({ token: TOKEN }), none)).status).toBe(401);
    expect(none.acceptMock).not.toHaveBeenCalled();
    const d = deps();
    await handleInviteAccept(req({ token: TOKEN, userId: "someone-else" }), d);
    expect(d.acceptMock).toHaveBeenCalledWith("user-1", TOKEN);
  });

  it("stops a user over the limit before touching the invite", async () => {
    const d = deps({ withinLimit: () => Promise.resolve(false) });
    const res = await handleInviteAccept(req({ token: TOKEN }), d);
    expect(res.status).toBe(429);
    expect(d.acceptMock).not.toHaveBeenCalled();
  });

  it("gives ONE answer for every invite failure (bad, used, expired, revoked, other account, unverified)", async () => {
    const bodies = new Set<string>();
    for (const code of ["invalid_invite", "email_not_verified"]) {
      const d = deps({
        accept: () => Promise.reject(Object.assign(new Error(code), { code })),
      });
      const res = await handleInviteAccept(req({ token: TOKEN }), d);
      expect(res.status).toBe(400);
      bodies.add(await res.text());
    }
    expect([...bodies]).toEqual([JSON.stringify({ code: "invite.invalid" })]);
  });

  it("answers 500 with a fixed body on any other failure and logs only the error name", async () => {
    const log = vi.fn();
    const d = deps({
      accept: () => Promise.reject(new Error(`postgres://user:secret@host/db token=${TOKEN}`)),
      logFailure: log,
    });
    const res = await handleInviteAccept(req({ token: TOKEN }), d);
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(JSON.stringify({ code: "error" }));
    expect(log).toHaveBeenCalledWith("Error");
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
    expect(JSON.stringify(log.mock.calls)).not.toContain(TOKEN);
  });
});
