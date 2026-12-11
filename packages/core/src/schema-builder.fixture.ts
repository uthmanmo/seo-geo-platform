import { z } from "zod";

const text = z.string().trim().min(1).max(320);
const url = z.string().max(2048);
const date = z.iso.date();
const presets = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("Article"),
    headline: text,
    author: z.strictObject({ type: z.enum(["Person", "Organization"]), name: text }),
    datePublished: date.optional(),
    dateModified: date.optional(),
  }),
  z.strictObject({ kind: z.literal("Organization"), name: text, url }),
  z.strictObject({
    kind: z.literal("BreadcrumbList"),
    items: z
      .array(z.strictObject({ label: text, url }))
      .min(2)
      .max(20),
  }),
]);
const source = "https://schema.org";
const help = {
  Article: "https://developers.google.com/search/docs/appearance/structured-data/article",
  Organization: "https://developers.google.com/search/docs/appearance/structured-data/organization",
  BreadcrumbList: "https://developers.google.com/search/docs/appearance/structured-data/breadcrumb",
} as const;

function localUrl(raw: string, host: string) {
  if (raw.length > 2048 || !raw.startsWith(`https://${host}/`)) return null;
  try {
    const address = new URL(raw);
    return address.hostname === host &&
      !address.username &&
      !address.password &&
      !address.port &&
      !address.hash &&
      address.href === raw
      ? address.href
      : null;
  } catch {
    return null;
  }
}

/** Text serialization only: no publishing, external validation, fetch, draft storage, or HTML/script tag. */
export function buildSchemaFixture(input: {
  verifiedHost: string;
  page: string;
  matchesVisibleContent: boolean;
  facts: unknown;
  existing?: { page: string; types: readonly string[] };
}) {
  if (!input.matchesVisibleContent) return { status: "confirmation_required" } as const;
  const invalid = { status: "invalid_facts" } as const;
  const { verifiedHost, page } = input;
  if (
    !/^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/.test(verifiedHost) ||
    !localUrl(page, verifiedHost)
  )
    return invalid;
  const result = presets.safeParse(input.facts);
  if (!result.success) return invalid;
  const facts = result.data;
  let details: object;
  switch (facts.kind) {
    case "Article": {
      const { headline, author, datePublished, dateModified } = facts;
      if (datePublished && dateModified && dateModified < datePublished) return invalid;
      details = {
        headline,
        author: { "@type": author.type, name: author.name },
        datePublished,
        dateModified,
      };
      break;
    }
    case "Organization": {
      const home = localUrl(facts.url, verifiedHost);
      if (!home) return invalid;
      details = { name: facts.name, url: home };
      break;
    }
    case "BreadcrumbList": {
      const urls = new Set<string>();
      const itemListElement = [];
      for (const { label, url } of facts.items) {
        const item = localUrl(url, verifiedHost);
        if (!item || urls.has(item)) return invalid;
        urls.add(item);
        itemListElement.push({
          "@type": "ListItem",
          position: itemListElement.length + 1,
          name: label,
          item,
        });
      }
      if (itemListElement.at(-1)?.item !== page) return invalid;
      details = { itemListElement };
      break;
    }
  }
  const json = JSON.stringify({ "@context": source, "@type": facts.kind, ...details }, null, 2)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
  const duplicate = input.existing?.page === page && input.existing.types.includes(facts.kind);
  return {
    status: "ready",
    ruleVersion: "fixture-v1",
    json,
    vocabulary: "preset_validated",
    warning: duplicate ? "existing_type_observed" : null,
    google: { status: "eligibility_not_assessed", url: help[facts.kind] },
  } as const;
}
