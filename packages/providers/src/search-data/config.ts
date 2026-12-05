import { z } from "zod";
import { PROVIDER_CATEGORIES } from "./types.ts";

// Binding config (addendum ب-3, ب-4): which providers serve a category, in what order.
// Values here are structure only. Caps default to zero: nothing spends unless a value is set.

const link = z.strictObject({
  providerId: z.string().min(1).max(64),
  role: z.enum(["primary", "fallback", "shadow"]),
  enabled: z.boolean(),
  /** Set for providers with a legal or terms risk. Such a link cannot be enabled without a documented flag. */
  legalFlag: z.string().min(1).max(64).optional(),
});

const binding = z.strictObject({
  category: z.enum(PROVIDER_CATEGORIES),
  mode: z.enum(["free", "paid", "hybrid"]),
  chain: z.array(link).min(1).max(20),
  budget: z
    .strictObject({
      monthlyUsdCap: z.number().min(0).default(0),
      perRunUsdCap: z.number().min(0).default(0),
    })
    .default({ monthlyUsdCap: 0, perRunUsdCap: 0 }),
});

export const bindingConfigSchema = z
  .strictObject({ bindings: z.array(binding).max(50) })
  .superRefine((cfg, ctx) => {
    const seen = new Set<string>();
    for (const [i, b] of cfg.bindings.entries()) {
      if (seen.has(b.category)) {
        ctx.addIssue({
          code: "custom",
          path: ["bindings", i, "category"],
          message: "duplicate category",
        });
      }
      seen.add(b.category);
      if (b.mode === "free" && b.budget.monthlyUsdCap > 0) {
        ctx.addIssue({
          code: "custom",
          path: ["bindings", i, "budget"],
          message: "free mode cannot have a budget",
        });
      }
      for (const [j, l] of b.chain.entries()) {
        if (l.legalFlag !== undefined && l.enabled) {
          ctx.addIssue({
            code: "custom",
            path: ["bindings", i, "chain", j, "enabled"],
            message: "a link with a legal flag cannot be enabled by config",
          });
        }
      }
    }
  });

export type BindingConfig = z.infer<typeof bindingConfigSchema>;
export type Binding = BindingConfig["bindings"][number];
