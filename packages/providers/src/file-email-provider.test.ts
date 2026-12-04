import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileEmailProvider } from "./file-email-provider.ts";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "mail-test-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("FileEmailProvider", () => {
  it("writes each email to its own html file and never overwrites", async () => {
    const p = new FileEmailProvider({ dir, from: "noreply@example.com" });
    const a = await p.send({ to: "a@example.com", subject: "One", html: "<p>hello</p>" });
    const b = await p.send({ to: "a@example.com", subject: "One", html: "<p>hello</p>" });
    expect(a.id).not.toBe(b.id);
    expect(await readdir(dir)).toHaveLength(2);
    const html = await readFile(a.path, "utf8");
    expect(html).toContain("<p>hello</p>");
    expect(html).toContain("a@example.com");
    expect(html).toContain("noreply@example.com");
    expect(a.path.startsWith(dir)).toBe(true);
    expect(a.path.endsWith(".html")).toBe(true);
  });

  it("creates the output directory when missing", async () => {
    const nested = join(dir, "nested", "mail");
    const p = new FileEmailProvider({ dir: nested, from: "noreply@example.com" });
    await p.send({ to: "a@example.com", subject: "Hi", html: "<p>x</p>" });
    expect(await readdir(nested)).toHaveLength(1);
  });

  it("escapes header values so a subject cannot inject markup", async () => {
    const p = new FileEmailProvider({ dir, from: "noreply@example.com" });
    const r = await p.send({
      to: "a@example.com",
      subject: "<script>alert(1)</script>",
      html: "<p>x</p>",
    });
    const html = await readFile(r.path, "utf8");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("rejects invalid recipients and header injection and writes nothing", async () => {
    const p = new FileEmailProvider({ dir, from: "noreply@example.com" });
    await expect(p.send({ to: "not-an-email", subject: "x", html: "x" })).rejects.toThrow();
    await expect(
      p.send({ to: "a@example.com", subject: "x\r\nBcc: evil@example.com", html: "x" }),
    ).rejects.toThrow();
    expect(await readdir(dir)).toHaveLength(0);
  });

  it("keeps Arabic content intact (UTF-8) and marks the document RTL-safe", async () => {
    const p = new FileEmailProvider({ dir, from: "noreply@example.com" });
    const r = await p.send({
      to: "a@example.com",
      subject: "مرحباً بك",
      html: '<p dir="rtl">أهلاً وسهلاً</p>',
    });
    const html = await readFile(r.path, "utf8");
    expect(html).toContain("مرحباً بك");
    expect(html).toContain("أهلاً وسهلاً");
    expect(html).toContain('charset="utf-8"');
  });
});
