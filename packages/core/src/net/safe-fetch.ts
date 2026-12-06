import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { classifyIp, isBlockedHostname } from "./ip.ts";

// Safe fetch (spec section 9, T0.4). All user-supplied URLs go through here and nowhere else.
//
// Steps for every hop (the first request and every redirect):
//   1. Parse with the WHATWG URL parser (this normalises 2130706433, 0x7f.1, 127.1 to 127.0.0.1).
//   2. Allow only http and https, no credentials in the URL, only allowed ports.
//   3. Block known internal host names, then resolve the name ONCE and check EVERY address.
//   4. Connect to the checked IP address itself (pinned), keeping Host and TLS server name. A second DNS
//      answer cannot be used, which closes the DNS rebinding gap between check and connect.
//   5. Redirects are followed by hand, at most `maxRedirects`, each one through steps 1 to 4.
// Size and time limits apply to the whole call. Responses are read as raw bytes without
// content decoding (no Accept-Encoding is sent), so a compressed bomb cannot expand.

export type SafeFetchErrorCode =
  | "bad_url"
  | "bad_scheme"
  | "bad_port"
  | "credentials_in_url"
  | "blocked_host"
  | "blocked_address"
  | "dns_failure"
  | "too_many_redirects"
  | "bad_redirect"
  | "too_large"
  | "timeout"
  | "network_error"
  | "bad_method";

export class SafeFetchError extends Error {
  readonly code: SafeFetchErrorCode;
  constructor(code: SafeFetchErrorCode, message: string) {
    super(message);
    this.name = "SafeFetchError";
    this.code = code;
  }
}

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

export interface TransportRequest {
  url: URL;
  address: ResolvedAddress;
  method: "GET" | "HEAD";
  headers: Record<string, string>;
  maxBytes: number;
  signal: AbortSignal;
}

export interface TransportResponse {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
}

export type Resolver = (hostname: string) => Promise<ResolvedAddress[]>;
export type Transport = (request: TransportRequest) => Promise<TransportResponse>;

export interface SafeFetchOptions {
  method?: "GET" | "HEAD";
  headers?: Record<string, string>;
  maxRedirects?: number;
  timeoutMs?: number;
  maxBytes?: number;
  allowedPorts?: readonly number[];
  /**
   * What to do with a redirect (3xx with a location). "follow" (the default, the old behaviour)
   * follows it through every check. "stop" and a function that returns false end the call at the
   * 3xx answer WITHOUT any request, DNS lookup or connection for the target: the answer comes back
   * as it is, with `refusedRedirect` set to the absolute target. The target is still parsed and
   * must be http(s) without credentials on an allowed port, so a hostile location still throws.
   */
  redirect?: "follow" | "stop" | ((from: URL, to: URL) => boolean);
}

export interface SafeFetchResult {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
  /** Final URL after redirects. */
  url: string;
  redirects: number;
  /** Set only when the redirect policy refused to follow: the absolute target, never requested. */
  refusedRedirect?: string;
}

export interface SafeFetchDeps {
  resolver?: Resolver;
  transport?: Transport;
}

const DEFAULTS = {
  maxRedirects: 5,
  timeoutMs: 10_000,
  maxBytes: 5 * 1024 * 1024,
  allowedPorts: [80, 443] as readonly number[],
};

const SENSITIVE_HEADERS = ["authorization", "cookie", "proxy-authorization"];

export const systemResolver: Resolver = async (hostname) => {
  try {
    const results = await dnsLookup(hostname, { all: true, order: "verbatim" });
    return results.map((r) => ({ address: r.address, family: r.family === 6 ? 6 : 4 }));
  } catch {
    throw new SafeFetchError("dns_failure", "host could not be resolved");
  }
};

/** Real transport: connects to the pinned address, never to the name. Exported for direct tests. */
export const pinnedTransport: Transport = (req) =>
  new Promise<TransportResponse>((resolve, reject) => {
    const isHttps = req.url.protocol === "https:";
    const lib = isHttps ? https : http;
    const hostHeader = req.url.host;
    const request = lib.request(
      {
        host: req.address.address,
        family: req.address.family,
        port: req.url.port === "" ? (isHttps ? 443 : 80) : Number(req.url.port),
        method: req.method,
        path: `${req.url.pathname}${req.url.search}`,
        headers: { ...req.headers, host: hostHeader },
        // TLS: certificate is checked against the original host name, not the IP.
        ...(isHttps ? { servername: isIP(req.url.hostname) === 0 ? req.url.hostname : "" } : {}),
        agent: false,
        signal: req.signal,
      },
      (response) => {
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > req.maxBytes) {
            response.destroy();
            reject(new SafeFetchError("too_large", "response is larger than the limit"));
            return;
          }
          chunks.push(chunk);
        });
        response.on("end", () => {
          const headers: Record<string, string> = {};
          for (const [name, value] of Object.entries(response.headers)) {
            if (value !== undefined)
              headers[name.toLowerCase()] = Array.isArray(value) ? value.join(", ") : value;
          }
          resolve({ status: response.statusCode ?? 0, headers, body: Buffer.concat(chunks) });
        });
        response.on("error", () => {
          reject(new SafeFetchError("network_error", "response failed"));
        });
      },
    );
    request.on("error", (error: Error) => {
      if (error instanceof SafeFetchError) reject(error);
      else if (req.signal.aborted) reject(new SafeFetchError("timeout", "request timed out"));
      else reject(new SafeFetchError("network_error", "request failed"));
    });
    request.end();
  });

function validateUrl(raw: string, allowedPorts: readonly number[]): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SafeFetchError("bad_url", "not a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SafeFetchError("bad_scheme", "only http and https are allowed");
  }
  if (url.username !== "" || url.password !== "") {
    throw new SafeFetchError("credentials_in_url", "credentials in the URL are not allowed");
  }
  const port = url.port === "" ? (url.protocol === "https:" ? 443 : 80) : Number(url.port);
  if (!allowedPorts.includes(port)) throw new SafeFetchError("bad_port", "port is not allowed");
  if (url.hostname === "") throw new SafeFetchError("bad_url", "missing host");
  return url;
}

/** Every returned address has been checked. The first is preferred, the rest are fallbacks. */
async function resolveChecked(url: URL, resolver: Resolver): Promise<ResolvedAddress[]> {
  const host = url.hostname.startsWith("[") ? url.hostname.slice(1, -1) : url.hostname;
  if (isIP(host) !== 0) {
    const verdict = classifyIp(host);
    if (!verdict.allowed)
      throw new SafeFetchError("blocked_address", `address is blocked (${verdict.reason})`);
    return [{ address: host, family: verdict.version === 6 ? 6 : 4 }];
  }
  if (isBlockedHostname(host)) throw new SafeFetchError("blocked_host", "host name is blocked");
  const answers = await resolver(host);
  if (answers.length === 0) throw new SafeFetchError("dns_failure", "host has no addresses");
  // Every answer must be public. One private answer blocks the host (mixed answers are an attack shape).
  for (const answer of answers) {
    const verdict = classifyIp(answer.address);
    if (!verdict.allowed)
      throw new SafeFetchError(
        "blocked_address",
        `host resolves to a blocked address (${verdict.reason})`,
      );
  }
  return answers;
}

export function createSafeFetch(deps: SafeFetchDeps = {}) {
  const resolver = deps.resolver ?? systemResolver;
  const transport = deps.transport ?? pinnedTransport;

  return async function safeFetch(
    rawUrl: string,
    options: SafeFetchOptions = {},
  ): Promise<SafeFetchResult> {
    const method = options.method ?? "GET";
    if ((method as string) !== "GET" && (method as string) !== "HEAD")
      throw new SafeFetchError("bad_method", "only GET and HEAD are allowed");
    const maxRedirects = options.maxRedirects ?? DEFAULTS.maxRedirects;
    const maxBytes = options.maxBytes ?? DEFAULTS.maxBytes;
    const timeoutMs = options.timeoutMs ?? DEFAULTS.timeoutMs;
    const allowedPorts = options.allowedPorts ?? DEFAULTS.allowedPorts;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);
    const deadline = new Promise<never>((_, reject) => {
      controller.signal.addEventListener("abort", () => {
        reject(new SafeFetchError("timeout", "request timed out"));
      });
    });
    deadline.catch(() => undefined);

    const run = async (): Promise<SafeFetchResult> => {
      let current = validateUrl(rawUrl, allowedPorts);
      let headers: Record<string, string> = {
        "user-agent": "RasadBot/0 (+safe-fetch)",
        accept: "*/*",
        ...Object.fromEntries(
          Object.entries(options.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
        ),
      };
      delete headers["accept-encoding"];
      delete headers.host;
      for (let hop = 0; ; hop += 1) {
        const addresses = await resolveChecked(current, resolver);
        let response: TransportResponse | undefined;
        for (const [index, address] of addresses.entries()) {
          try {
            response = await transport({
              url: current,
              address,
              method,
              headers,
              maxBytes,
              signal: controller.signal,
            });
            break;
          } catch (error) {
            // Only a failed connection moves on to the next address, and only to one that was
            // already checked above. Every other error (too large, timeout) ends the call.
            const retry =
              error instanceof SafeFetchError &&
              error.code === "network_error" &&
              index < addresses.length - 1 &&
              !controller.signal.aborted;
            if (!retry) throw error;
          }
        }
        if (response === undefined) throw new SafeFetchError("network_error", "request failed");
        if (response.body.length > maxBytes)
          throw new SafeFetchError("too_large", "response is larger than the limit");
        const isRedirect = [301, 302, 303, 307, 308].includes(response.status);
        if (!isRedirect) {
          return {
            status: response.status,
            headers: response.headers,
            body: response.body,
            url: current.href,
            redirects: hop,
          };
        }
        const location = response.headers.location;
        if (location === undefined || location === "")
          throw new SafeFetchError("bad_redirect", "redirect without a location");
        let next: URL;
        try {
          next = new URL(location, current);
        } catch {
          throw new SafeFetchError("bad_redirect", "redirect location is not a valid URL");
        }
        next = validateUrl(next.href, allowedPorts);
        const policy = options.redirect ?? "follow";
        let follow: boolean;
        if (policy === "follow") follow = true;
        else if (policy === "stop") follow = false;
        else {
          try {
            follow = policy(current, next);
          } catch {
            follow = false; // a policy that fails never lets a request through
          }
        }
        if (!follow) {
          return {
            status: response.status,
            headers: response.headers,
            body: response.body,
            url: current.href,
            redirects: hop,
            refusedRedirect: next.href,
          };
        }
        if (hop >= maxRedirects)
          throw new SafeFetchError("too_many_redirects", "too many redirects");
        if (next.origin !== current.origin) {
          headers = Object.fromEntries(
            Object.entries(headers).filter(([name]) => !SENSITIVE_HEADERS.includes(name)),
          );
        }
        current = next;
      }
    };

    try {
      return await Promise.race([run(), deadline]);
    } finally {
      clearTimeout(timer);
    }
  };
}

/** The shared fetch. Production code imports this one. */
export const safeFetch = createSafeFetch();
