import { randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { expect, type Page } from "@playwright/test";

export interface Account {
  name: string;
  email: string;
  password: string;
}

export function newAccount(): Account {
  return {
    name: "E2E User",
    email: `e2e-${randomBytes(5).toString("hex")}@example.test`,
    password: `e2e-${randomBytes(9).toString("hex")}`,
  };
}

/** The verification token the app wrote to the file mailbox for this address. */
export async function verificationToken(email: string): Promise<string> {
  const dir = process.env.E2E_MAIL_DIR;
  if (dir === undefined) throw new Error("E2E_MAIL_DIR is not set");
  for (let i = 0; i < 40; i += 1) {
    for (const file of await readdir(dir).catch(() => [] as string[])) {
      const text = await readFile(join(dir, file), "utf8");
      if (!text.includes(email)) continue;
      const token = /\/verify\/([A-Za-z0-9_-]+)/.exec(text)?.[1];
      if (token !== undefined) return token;
    }
    await sleep(250);
  }
  throw new Error("no verification mail arrived for the test address");
}

const axeSource = readFile(createRequire(import.meta.url).resolve("axe-core"), "utf8");

interface AxeViolation {
  id: string;
  impact: string | null;
  nodes: { target: unknown }[];
}

/**
 * Runs axe on the page as it is now. Serious and critical violations fail the test. Colour contrast
 * is judged by the token contrast check, not here (the rule needs final painted colours and is
 * noisy on unstyled forms), so it is the only rule switched off.
 */
export async function expectNoSeriousAxeViolations(page: Page, where: string): Promise<void> {
  await page.evaluate(await axeSource);
  const violations = await page.evaluate(async (): Promise<AxeViolation[]> => {
    const scope = globalThis as unknown as {
      document: unknown;
      axe: {
        run: (ctx: unknown, opts: unknown) => Promise<{ violations: AxeViolation[] }>;
      };
    };
    const result = await scope.axe.run(scope.document, {
      rules: { "color-contrast": { enabled: false } },
    });
    return result.violations;
  });
  const serious = violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact ?? ""}) ${JSON.stringify(v.nodes.map((n) => n.target))}`);
  expect(serious, `axe on ${where}`).toEqual([]);
}
