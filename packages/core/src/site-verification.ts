// Z1.2: site ownership check logic (addendum ب-1, sv_site_verifications).
// Pure logic with two injected lookups, so it runs without a network in tests:
//   - fetchUrl: in production `safeFetch` from ./net (SSRF checks, pinned address, size and time limits)
//   - resolveTxt: in production `dns.promises.resolveTxt`
// No live lookup is wired yet. The owner publishes a public challenge token on the domain by one of
// three methods. The token is not a secret: it proves control only, and expires.
import { randomBytes } from "node:crypto";
import { isAllowedUrl } from "./allowed-host.ts";

export type VerificationMethod = "dns_txt" | "html_file" | "meta_tag";

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const DNS_LABEL = "_rasad-verify";
export const FILE_PATH = "/.well-known/rasad-site-verification.txt";
export const META_NAME = "rasad-site-verification";
export const VALUE_PREFIX = "rasad-site-verification=";

/** 32 random bytes as 43 url-safe characters (matches the database check). */
export function generateToken(random: (n: number) => Buffer = randomBytes): string {
  return random(32).toString("base64url");
}

export interface Challenge {
  method: VerificationMethod;
  /** What the owner must publish, in words the UI can show. */
  instruction: { kind: VerificationMethod; where: string; value: string };
}

export function describeChallenge(
  domain: string,
  method: VerificationMethod,
  token: string,
): Challenge {
  if (!TOKEN_PATTERN.test(token)) throw new Error("invalid token");
  const value = `${VALUE_PREFIX}${token}`;
  switch (method) {
    case "dns_txt":
      return { method, instruction: { kind: method, where: `${DNS_LABEL}.${domain}`, value } };
    case "html_file":
      return {
        method,
        instruction: { kind: method, where: `https://${domain}${FILE_PATH}`, value },
      };
    case "meta_tag":
      return {
        method,
        instruction: {
          kind: method,
          where: `https://${domain}/ (inside <head>)`,
          value: `<meta name="${META_NAME}" content="${token}">`,
        },
      };
  }
}

export type VerificationFailure =
  | "expired"
  | "bad_domain"
  | "not_found"
  | "mismatch"
  | "bad_status"
  | "redirect_off_domain"
  | "fetch_blocked"
  | "fetch_failed"
  | "dns_failed"
  | "page_too_large";

export type VerificationOutcome = { ok: true } | { ok: false; code: VerificationFailure };

export interface FetchedPage {
  status: number;
  body: Buffer;
  /** Final URL after redirects. */
  url: string;
}

export interface VerifierDeps {
  fetchUrl(url: string): Promise<FetchedPage>;
  resolveTxt(name: string): Promise<string[][]>;
}

export interface VerifyInput {
  domain: string;
  method: VerificationMethod;
  token: string;
  expiresAt: Date;
  now: Date;
}

const DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
/** Pages are read up to this many bytes (the head of a document is what matters). */
const MAX_BODY = 512 * 1024;

export function sameSite(finalUrl: string, domain: string): boolean {
  return isAllowedUrl(finalUrl, domain); // the rule lives in allowed-host.ts, shared with the crawler
}

/** Returns the content of every <meta name="rasad-site-verification"> inside the head, ignoring comments, scripts and styles. */
export function extractMetaTokens(html: string): string[] {
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, "");
  const headEnd = cleaned.search(/<\/head\s*>/i);
  const bodyStart = cleaned.search(/<body\b/i);
  const limit = headEnd >= 0 ? headEnd : bodyStart >= 0 ? bodyStart : cleaned.length;
  const scope = cleaned.slice(0, limit);
  const found: string[] = [];
  for (const tag of scope.match(/<meta\b[^>]*>/gi) ?? []) {
    const attr = (name: string): string | undefined => {
      const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(
        tag,
      );
      return m?.[1] ?? m?.[2] ?? m?.[3];
    };
    if (attr("name")?.toLowerCase() === META_NAME) {
      const content = attr("content");
      if (content !== undefined) found.push(content.trim());
    }
  }
  return found;
}

/** Manual submission keeps the original deadline. */
export function createVerifier(deps: VerifierDeps) {
  const check = createProofChecker(deps);
  return async function verify(input: VerifyInput): Promise<VerificationOutcome> {
    if (input.now.getTime() >= input.expiresAt.getTime()) return { ok: false, code: "expired" };
    return check(input);
  };
}

/** Offline-only recheck of an already accepted proof. Never use for initial submissions. */
export function createAcceptedProofRecheckFixture(deps: VerifierDeps) {
  return createProofChecker(deps);
}

function createProofChecker(deps: VerifierDeps) {
  return async function check(
    input: Pick<VerifyInput, "domain" | "method" | "token">,
  ): Promise<VerificationOutcome> {
    if (
      !DOMAIN.test(input.domain) ||
      !/[a-z]/.test(input.domain.split(".").pop() ?? "") ||
      !TOKEN_PATTERN.test(input.token)
    ) {
      return { ok: false, code: "bad_domain" };
    }
    const expected = `${VALUE_PREFIX}${input.token}`;

    if (input.method === "dns_txt") {
      let records: string[][];
      try {
        records = await deps.resolveTxt(`${DNS_LABEL}.${input.domain}`);
      } catch (error) {
        const code = (error as { code?: string }).code;
        return {
          ok: false,
          code: code === "ENOTFOUND" || code === "ENODATA" ? "not_found" : "dns_failed",
        };
      }
      const values = records.map((chunks) => chunks.join(""));
      if (values.length === 0) return { ok: false, code: "not_found" };
      return values.some((v) => v.trim() === expected)
        ? { ok: true }
        : { ok: false, code: "mismatch" };
    }

    const url =
      input.method === "html_file"
        ? `https://${input.domain}${FILE_PATH}`
        : `https://${input.domain}/`;
    let page: FetchedPage;
    try {
      page = await deps.fetchUrl(url);
    } catch (error) {
      const code = (error as { code?: string }).code ?? "";
      if (code === "too_large") return { ok: false, code: "page_too_large" };
      if (
        code === "blocked_host" ||
        code === "blocked_address" ||
        code === "bad_scheme" ||
        code === "bad_port"
      ) {
        return { ok: false, code: "fetch_blocked" };
      }
      return { ok: false, code: "fetch_failed" };
    }
    if (!sameSite(page.url, input.domain)) return { ok: false, code: "redirect_off_domain" };
    if (page.status === 404 || page.status === 410) return { ok: false, code: "not_found" };
    if (page.status < 200 || page.status >= 300) return { ok: false, code: "bad_status" };
    if (page.body.length > MAX_BODY) return { ok: false, code: "page_too_large" };
    const text = page.body.toString("utf8");
    if (input.method === "html_file") {
      return text.trim() === expected ? { ok: true } : { ok: false, code: "mismatch" };
    }
    const tokens = extractMetaTokens(text);
    if (tokens.length === 0) return { ok: false, code: "not_found" };
    return tokens.includes(input.token) ? { ok: true } : { ok: false, code: "mismatch" };
  };
}
