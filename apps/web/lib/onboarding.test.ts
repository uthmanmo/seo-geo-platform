import { describe, expect, it } from "vitest";
import { createWorkspaceForUser } from "./onboarding";

const failing = (code: string) => ({
  createWorkspace: () => Promise.reject(Object.assign(new Error(code), { code })),
});

describe("createWorkspaceForUser", () => {
  it("returns the normalised slug on success and passes the session user, not form data", async () => {
    const calls: unknown[][] = [];
    const creator = {
      createWorkspace: (...args: unknown[]) => {
        calls.push(args);
        return Promise.resolve({ id: "x" });
      },
    };
    const result = await createWorkspaceForUser(creator, "u1", { name: "Acme", slug: " Acme-Co " });
    expect(result).toEqual({ ok: true, slug: "acme-co" });
    expect(calls[0]?.[0]).toBe("u1");
  });
  it("maps service errors to four messages and hides everything else", async () => {
    const run = (code: string) =>
      createWorkspaceForUser(failing(code), "u1", { name: "A", slug: "ab" });
    expect(await run("validation")).toEqual({ ok: false, error: "invalid" });
    expect(await run("slug_taken")).toEqual({ ok: false, error: "slugTaken" });
    expect(await run("email_not_verified")).toEqual({ ok: false, error: "unverified" });
    expect(await run("forbidden")).toEqual({ ok: false, error: "generic" });
    expect(await run("ECONNREFUSED")).toEqual({ ok: false, error: "generic" });
  });
});
