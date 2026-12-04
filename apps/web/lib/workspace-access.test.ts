import { describe, expect, it } from "vitest";
import { findMembership, type MembershipRow } from "./workspace-access";

const mine: MembershipRow[] = [
  { id: "w1", slug: "acme", role: "owner" },
  { id: "w2", slug: "beta", role: "viewer" },
];

describe("findMembership", () => {
  it("finds the user's own workspace and its role", async () => {
    expect(await findMembership("u1", "beta", () => Promise.resolve(mine))).toEqual(mine[1]);
  });
  it("gives the same null for a slug that is not theirs and one that does not exist", async () => {
    const list = () => Promise.resolve(mine);
    expect(await findMembership("u1", "someone-elses", list)).toBeNull();
    expect(await findMembership("u1", "does-not-exist", list)).toBeNull();
  });
  it("only asks for the signed-in user's list", async () => {
    const asked: string[] = [];
    await findMembership("u1", "acme", (id) => {
      asked.push(id);
      return Promise.resolve(mine);
    });
    expect(asked).toEqual(["u1"]);
  });
  it("treats a database failure as no membership", async () => {
    expect(await findMembership("u1", "acme", () => Promise.reject(new Error("db")))).toBeNull();
  });
});
