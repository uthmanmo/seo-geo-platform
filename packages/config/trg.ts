import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Switch trigger settings (see the search visibility owner-decisions ADR). Every number lives in trg.defaults.json, labelled
 * provisional. A trigger can only notify the owner: nothing here switches a provider or spends.
 */
export const TRG_KEYS = ["TRG-CLIENTS", "TRG-MRR", "TRG-USAGE", "TRG-QUALITY", "TRG-RISK"] as const;
export type TrgKey = (typeof TRG_KEYS)[number];

export interface TrgTrigger {
  threshold: number;
  unit: string;
  sustainedDays?: number;
  meaning: string;
}

export interface TrgConfig {
  label: string;
  setBy: "assistant_proposal" | "owner";
  provisional: boolean;
  notifyOnly: true;
  triggers: Record<TrgKey, TrgTrigger>;
}

function fail(what: string): never {
  throw new Error(`invalid trg config: ${what}`);
}

export function parseTrgConfig(raw: unknown): TrgConfig {
  if (typeof raw !== "object" || raw === null) return fail("not an object");
  const o = raw as Record<string, unknown>;
  if (o.notifyOnly !== true) return fail("notifyOnly must be true");
  if (o.setBy !== "assistant_proposal" && o.setBy !== "owner") return fail("setBy");
  if (typeof o.provisional !== "boolean") return fail("provisional");
  if (o.setBy !== "owner" && !o.provisional) return fail("only the owner can make a value final");
  if (typeof o.label !== "string" || o.label.length === 0) return fail("label");
  const t = o.triggers;
  if (typeof t !== "object" || t === null) return fail("triggers");
  const triggers = {} as Record<TrgKey, TrgTrigger>;
  for (const key of TRG_KEYS) {
    const v = (t as Record<string, unknown>)[key];
    if (typeof v !== "object" || v === null) return fail(key);
    const r = v as Record<string, unknown>;
    if (typeof r.threshold !== "number" || !Number.isFinite(r.threshold) || r.threshold < 0)
      return fail(`${key} threshold`);
    if (typeof r.unit !== "string" || r.unit.length === 0) return fail(`${key} unit`);
    if (typeof r.meaning !== "string") return fail(`${key} meaning`);
    const days = r.sustainedDays;
    if (days !== undefined && (typeof days !== "number" || !Number.isInteger(days) || days < 1))
      return fail(`${key} sustainedDays`);
    triggers[key] = {
      threshold: r.threshold,
      unit: r.unit,
      meaning: r.meaning,
      ...(days === undefined ? {} : { sustainedDays: days }),
    };
  }
  for (const k of Object.keys(t))
    if (!(TRG_KEYS as readonly string[]).includes(k)) return fail(`unknown trigger ${k}`);
  return { label: o.label, setBy: o.setBy, provisional: o.provisional, notifyOnly: true, triggers };
}

export function readTrgConfig(): TrgConfig {
  const path = join(dirname(fileURLToPath(import.meta.url)), "trg.defaults.json");
  return parseTrgConfig(JSON.parse(readFileSync(path).toString()));
}
