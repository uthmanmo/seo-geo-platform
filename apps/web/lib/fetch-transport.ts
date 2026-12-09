// ADR-016 slice A: the real HTTP transport for an answer engine. It is a thin wrapper over fetch and
// nothing in the repo calls it with a real host in tests: tests point it at a local fake server.
// Rules: https only (plain http only for loopback, and only when the caller allows it), no redirects,
// a hard timeout, a response size cap, and no logging. Errors carry no URL, header or body.
import type { HttpRequest, HttpResponse, HttpTransport } from "@seo-geo/providers";

export interface FetchTransportOptions {
  fetchImpl?: typeof fetch;
  /** Allow http://127.0.0.1, http://localhost and http://[::1]. For tests against a local fake server. */
  allowLoopbackHttp?: boolean;
  /** Default 2 MB. A larger body is an error, not a truncation. */
  maxBodyBytes?: number;
}

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);

export function createFetchTransport(options: FetchTransportOptions = {}): HttpTransport {
  const doFetch = options.fetchImpl ?? fetch;
  const maxBytes = options.maxBodyBytes ?? 2_000_000;
  return async (req: HttpRequest): Promise<HttpResponse> => {
    let url: URL;
    try {
      url = new URL(req.url);
    } catch {
      throw new Error("transport: invalid url");
    }
    const secure = url.protocol === "https:";
    const loopbackHttp =
      url.protocol === "http:" && options.allowLoopbackHttp === true && LOOPBACK.has(url.hostname);
    if (!secure && !loopbackHttp) throw new Error("transport: https required");
    if (url.username !== "" || url.password !== "")
      throw new Error("transport: credentials in url");
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, req.timeoutMs);
    try {
      const res = await doFetch(url, {
        method: req.method,
        headers: req.headers,
        body: req.body,
        redirect: "error",
        signal: controller.signal,
      });
      const body = await readCapped(res, maxBytes);
      return { status: res.status, body };
    } catch {
      throw new Error("transport: request failed");
    } finally {
      clearTimeout(timer);
    }
  };
}

async function readCapped(res: Response, maxBytes: number): Promise<string> {
  if (res.body === null) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("transport: body too large");
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}
