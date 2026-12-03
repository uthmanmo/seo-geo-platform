import { describe, expect, it } from "vitest";
import { matchCommands, visibleCommands, type AppCommand } from "./commands";

const commands: AppCommand[] = [
  { id: "add", label: "إضافة موقع", href: "/sites/new", permission: "sites.write" },
  { id: "today", label: "Today", href: "/today" },
];

describe("commands", () => {
  it("finds إضافة موقع from the normalized query اضافه", () => {
    expect(matchCommands(commands, "اضافه").map((command) => command.id)).toEqual(["add"]);
  });

  it("hides commands the caller is not allowed to run", () => {
    expect(visibleCommands(commands, new Set()).map((command) => command.id)).toEqual(["today"]);
    expect(visibleCommands(commands, new Set(["sites.write"]))).toHaveLength(2);
  });
});
