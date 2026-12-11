import { z } from "zod";

const MAX_CHOICES = 100;
const MAX_PAGES = 10;
const PAGE_SIZE = 50;
const pageSchema = z.object({
  accountSummaries: z
    .array(
      z.object({
        propertySummaries: z
          .array(
            z.object({
              property: z.string().regex(/^properties\/[1-9][0-9]{0,30}$/),
              displayName: z
                .string()
                .trim()
                .min(1)
                .max(150)
                .regex(/^[^\p{Cc}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]+$/u),
            }),
          )
          .max(MAX_CHOICES)
          .default([]),
      }),
    )
    .max(PAGE_SIZE)
    .default([]),
  // Opaque, only forwarded to the same reader and never returned to a caller.
  nextPageToken: z
    .string()
    .max(2048)
    .regex(/^[\x21-\x7E]*$/)
    .optional(),
});

type FixtureReader = (query: { pageSize: number; pageToken?: string }) => Promise<unknown>;

/** Fixture-only inventory. No network, auth, ownership proof, or reachability from runtime. */
export async function readFixtureGa4Inventory(read: FixtureReader) {
  const unavailable = { status: "unavailable" } as const;
  const labels = new Map<string, string>();
  const seenTokens = new Set<string>();
  let token: string | undefined;
  for (let i = 0; i < MAX_PAGES; i++) {
    try {
      const response = pageSchema.safeParse(
        await read(
          token === undefined ? { pageSize: PAGE_SIZE } : { pageSize: PAGE_SIZE, pageToken: token },
        ),
      );
      if (!response.success) return unavailable;
      for (const account of response.data.accountSummaries) {
        for (const { property, displayName } of account.propertySummaries) {
          const existing = labels.get(property);
          if (existing !== undefined && existing !== displayName) return unavailable;
          labels.set(property, displayName);
          if (labels.size > MAX_CHOICES) return unavailable;
        }
      }
      token = response.data.nextPageToken;
      if (token === undefined || token === "") {
        return {
          status: "available",
          entries: [...labels].map(
            ([property, label]) => ({ provider: "ga4", property, label }) as const,
          ),
        } as const;
      }
      if (seenTokens.has(token)) return unavailable;
      seenTokens.add(token);
    } catch {
      return unavailable;
    }
  }
  return unavailable;
}
