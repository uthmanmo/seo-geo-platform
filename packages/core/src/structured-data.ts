// Z3.4: JSON-LD checks (C2 first slice, B5 entity signals). Pure: takes an HTML string, returns
// findings. No network. It reads <script type="application/ld+json"> blocks only (no Microdata or
// RDFa). Findings state facts: a block that does not parse, a node without @type, a missing
// property from the rule table, a FAQ question that is not visible in the page text, an
// Organization without @id or sameAs. Nothing here says a page will get a rich result.
//
// RULES is data, not logic. Each entry says who set it and that it is not yet checked against the
// current Google and schema.org documentation (TO VERIFY). The owner or a later task replaces the
// table in one place; the checks read it.

export const STRUCTURED_DATA_LIMITS = {
  maxBlocks: 50,
  maxBlockChars: 200_000,
  maxNodes: 500,
} as const;

export const STRUCTURED_DATA_RULES_META = {
  version: "z3.4-0",
  setBy: "assistant_proposal",
  verifiedAgainstDocs: false, // TO VERIFY against schema.org and Google Search Central
} as const;

/** Required properties per @type. Provisional. */
export const RULES: Readonly<Record<string, readonly string[]>> = {
  FAQPage: ["mainEntity"],
  Question: ["name", "acceptedAnswer"],
  Answer: ["text"],
  Article: ["headline"],
  NewsArticle: ["headline"],
  BlogPosting: ["headline"],
  Organization: ["name"],
  BreadcrumbList: ["itemListElement"],
};

export type StructuredFindingCode =
  | "jsonld_invalid"
  | "jsonld_no_type"
  | "jsonld_missing_property"
  | "jsonld_faq_not_visible"
  | "jsonld_org_no_id"
  | "jsonld_org_no_sameas";

export interface StructuredFinding {
  code: StructuredFindingCode;
  detail?: string;
}

type Json = unknown;
const isObj = (v: Json): v is Record<string, Json> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const BLOCK_RE = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
const LD_TYPE_RE =
  /type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)/i;

/** Raw text of each JSON-LD block, bounded. */
export function jsonLdBlocks(html: string): string[] {
  const out: string[] = [];
  BLOCK_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = BLOCK_RE.exec(html)) !== null && out.length < STRUCTURED_DATA_LIMITS.maxBlocks) {
    if (LD_TYPE_RE.test(m[1] ?? "")) out.push(m[2] ?? "");
  }
  return out;
}

const typesOf = (node: Record<string, Json>): string[] => {
  const t = node["@type"];
  if (typeof t === "string") return [t];
  if (Array.isArray(t)) return t.filter((x): x is string => typeof x === "string");
  return [];
};

const present = (v: Json): boolean => {
  if (v === undefined || v === null) return false;
  if (typeof v === "string") return v.trim() !== "";
  if (Array.isArray(v)) return v.length > 0;
  return true;
};

/** Every object node, following @graph and nested objects and arrays. Bounded. */
function collectNodes(root: Json, out: Record<string, Json>[]): void {
  const stack: Json[] = [root];
  while (stack.length > 0 && out.length < STRUCTURED_DATA_LIMITS.maxNodes) {
    const v = stack.pop();
    if (Array.isArray(v)) for (const x of v) stack.push(x);
    else if (isObj(v)) {
      out.push(v);
      for (const x of Object.values(v)) if (typeof x === "object" && x !== null) stack.push(x);
    }
  }
}

const visibleText = (html: string): string =>
  html
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .toLowerCase();

export function auditStructuredData(html: string): StructuredFinding[] {
  const blocks = jsonLdBlocks(html);
  if (blocks.length === 0) return [];
  const out: StructuredFinding[] = [];
  const add = (code: StructuredFindingCode, detail?: string): void => {
    const f: StructuredFinding = detail === undefined ? { code } : { code, detail };
    if (!out.some((o) => o.code === f.code && o.detail === f.detail)) out.push(f);
  };
  const nodes: Record<string, Json>[] = [];
  blocks.forEach((raw, i) => {
    if (raw.length > STRUCTURED_DATA_LIMITS.maxBlockChars) {
      add("jsonld_invalid", `block ${String(i + 1)}`);
      return;
    }
    try {
      collectNodes(JSON.parse(raw) as Json, nodes);
    } catch {
      add("jsonld_invalid", `block ${String(i + 1)}`);
    }
  });
  let text: string | null = null;
  for (const node of nodes) {
    const types = typesOf(node);
    // Plain values like {"@value": ...} or nested property objects (PostalAddress) may lack @type
    // legitimately; only a node that carries @context or @graph at the top is checked for it.
    if (types.length === 0 && "@context" in node) add("jsonld_no_type");
    for (const t of types) {
      for (const prop of RULES[t] ?? []) {
        if (!present(node[prop])) add("jsonld_missing_property", `${t}.${prop}`);
      }
      if (t === "Organization") {
        if (!present(node["@id"])) add("jsonld_org_no_id");
        if (!present(node.sameAs)) add("jsonld_org_no_sameas");
      }
      if (t === "Question" && typeof node.name === "string" && node.name.trim() !== "") {
        text ??= visibleText(html);
        const q = node.name.replace(/\s+/g, " ").trim().toLowerCase();
        if (!text.includes(q)) add("jsonld_faq_not_visible", q.slice(0, 60));
      }
    }
  }
  return out;
}

/** Every object node from the page's parseable JSON-LD blocks. Unreadable blocks are skipped. */
export function jsonLdNodes(html: string): Record<string, unknown>[] {
  const nodes: Record<string, Json>[] = [];
  for (const raw of jsonLdBlocks(html)) {
    if (raw.length > STRUCTURED_DATA_LIMITS.maxBlockChars) continue;
    try {
      collectNodes(JSON.parse(raw) as Json, nodes);
    } catch {
      // a block that does not parse is reported by auditStructuredData
    }
  }
  return nodes;
}

export const nodeTypes = typesOf;
