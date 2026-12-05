import { describe, expect, it } from "vitest";
import {
  FILE_PATH,
  META_NAME,
  TOKEN_PATTERN,
  createVerifier,
  describeChallenge,
  extractMetaTokens,
  generateToken,
  sameSite,
  type FetchedPage,
  type VerifierDeps,
  type VerifyInput,
} from "./site-verification.ts";

const token = generateToken();
const NOW = new Date("2026-12-05T10:00:00Z");
const base: VerifyInput = {
  domain: "example.test",
  method: "html_file",
  token,
  expiresAt: new Date("2026-12-12T10:00:00Z"),
  now: NOW,
};
const page = (body: string, over: Partial<FetchedPage> = {}): FetchedPage => ({
  status: 200,
  body: Buffer.from(body),
  url: `https://example.test${FILE_PATH}`,
  ...over,
});
const verifier = (deps: Partial<VerifierDeps>) =>
  createVerifier({
    fetchUrl: () => Promise.reject(new Error("no network in this test")),
    resolveTxt: () => Promise.reject(new Error("no network in this test")),
    ...deps,
  });
const err = (code: string) => Object.assign(new Error(code), { code });

describe("token and challenge", () => {
  it("makes 43 url-safe characters, different every time", () => {
    expect(token).toMatch(TOKEN_PATTERN);
    expect(generateToken()).not.toBe(token);
  });
  it("describes what to publish for each method and refuses a bad token", () => {
    expect(describeChallenge("example.test", "dns_txt", token).instruction.where).toBe(
      "_rasad-verify.example.test",
    );
    expect(describeChallenge("example.test", "html_file", token).instruction.where).toBe(
      `https://example.test${FILE_PATH}`,
    );
    expect(describeChallenge("example.test", "meta_tag", token).instruction.value).toContain(
      META_NAME,
    );
    expect(() => describeChallenge("example.test", "dns_txt", "short")).toThrow();
  });
});

describe("verifier: file", () => {
  it("accepts the exact value, with surrounding whitespace", async () => {
    const v = verifier({
      fetchUrl: () => Promise.resolve(page(`rasad-site-verification=${token}\n`)),
    });
    expect(await v(base)).toEqual({ ok: true });
  });
  it("refuses a wrong token, a prefix match and extra text", async () => {
    for (const body of [
      "rasad-site-verification=" + generateToken(),
      `rasad-site-verification=${token}x`,
      `hello rasad-site-verification=${token}`,
      token,
    ]) {
      const v = verifier({ fetchUrl: () => Promise.resolve(page(body)) });
      expect(await v(base), body).toEqual({ ok: false, code: "mismatch" });
    }
  });
  it("maps statuses and a redirect to another host", async () => {
    const run = (p: FetchedPage) => verifier({ fetchUrl: () => Promise.resolve(p) })(base);
    expect(await run(page("", { status: 404 }))).toEqual({ ok: false, code: "not_found" });
    expect(await run(page("", { status: 500 }))).toEqual({ ok: false, code: "bad_status" });
    expect(
      await run(page(`rasad-site-verification=${token}`, { url: "https://evil.test/x.txt" })),
    ).toEqual({ ok: false, code: "redirect_off_domain" });
    expect(
      await run(
        page(`rasad-site-verification=${token}`, { url: `https://www.example.test${FILE_PATH}` }),
      ),
    ).toEqual({ ok: true });
    expect(
      await run(
        page(`rasad-site-verification=${token}`, { url: "https://example.test.evil.test/" }),
      ),
    ).toEqual({ ok: false, code: "redirect_off_domain" });
  });
  it("maps fetch errors: blocked address, too large, others", async () => {
    const run = (code: string) => verifier({ fetchUrl: () => Promise.reject(err(code)) })(base);
    expect(await run("blocked_address")).toEqual({ ok: false, code: "fetch_blocked" });
    expect(await run("blocked_host")).toEqual({ ok: false, code: "fetch_blocked" });
    expect(await run("too_large")).toEqual({ ok: false, code: "page_too_large" });
    expect(await run("timeout")).toEqual({ ok: false, code: "fetch_failed" });
  });
  it("refuses an oversized body even when the fetcher returned it", async () => {
    const big = page(`rasad-site-verification=${token}`.padEnd(600 * 1024, " "));
    expect(await verifier({ fetchUrl: () => Promise.resolve(big) })(base)).toEqual({
      ok: false,
      code: "page_too_large",
    });
  });
});

describe("verifier: meta tag", () => {
  const meta = { ...base, method: "meta_tag" as const };
  const html = (head: string, body = "") =>
    `<!doctype html><html><head><title>x</title>${head}</head><body>${body}</body></html>`;
  const run = (h: string) =>
    verifier({ fetchUrl: () => Promise.resolve(page(h, { url: "https://example.test/" })) })(meta);

  it("accepts either attribute order and quote style", async () => {
    for (const tag of [
      `<meta name="${META_NAME}" content="${token}">`,
      `<meta content='${token}' name='${META_NAME}'/>`,
      `<META NAME=${META_NAME} CONTENT=${token}>`,
    ]) {
      expect(await run(html(tag)), tag).toEqual({ ok: true });
    }
  });
  it("ignores comments, scripts, styles and tags in the body", async () => {
    const t = `<meta name="${META_NAME}" content="${token}">`;
    expect(await run(html(`<!-- ${t} -->`))).toEqual({ ok: false, code: "not_found" });
    expect(await run(html(`<script>var s='${t}'</script>`))).toEqual({
      ok: false,
      code: "not_found",
    });
    expect(await run(html("", t))).toEqual({ ok: false, code: "not_found" });
  });
  it("refuses a different token", async () => {
    expect(await run(html(`<meta name="${META_NAME}" content="${generateToken()}">`))).toEqual({
      ok: false,
      code: "mismatch",
    });
  });
  it("extractMetaTokens returns every matching tag", () => {
    expect(
      extractMetaTokens(
        `<head><meta name="${META_NAME}" content="a"><meta name="${META_NAME}" content="b"></head>`,
      ),
    ).toEqual(["a", "b"]);
  });
});

describe("verifier: DNS TXT", () => {
  const dns = { ...base, method: "dns_txt" as const };
  it("accepts the record, including one split into chunks", async () => {
    const value = `rasad-site-verification=${token}`;
    const v = verifier({
      resolveTxt: () => Promise.resolve([["other"], [value.slice(0, 20), value.slice(20)]]),
    });
    expect(await v(dns)).toEqual({ ok: true });
  });
  it("asks for the challenge name only", async () => {
    let asked = "";
    await verifier({
      resolveTxt: (n) => {
        asked = n;
        return Promise.resolve([]);
      },
    })(dns);
    expect(asked).toBe("_rasad-verify.example.test");
  });
  it("maps no record, wrong record and resolver errors", async () => {
    expect(await verifier({ resolveTxt: () => Promise.resolve([]) })(dns)).toEqual({
      ok: false,
      code: "not_found",
    });
    expect(await verifier({ resolveTxt: () => Promise.resolve([["nope"]]) })(dns)).toEqual({
      ok: false,
      code: "mismatch",
    });
    expect(await verifier({ resolveTxt: () => Promise.reject(err("ENOTFOUND")) })(dns)).toEqual({
      ok: false,
      code: "not_found",
    });
    expect(await verifier({ resolveTxt: () => Promise.reject(err("ETIMEOUT")) })(dns)).toEqual({
      ok: false,
      code: "dns_failed",
    });
  });
});

describe("verifier: guards", () => {
  it("refuses an expired challenge before any lookup", async () => {
    let calls = 0;
    const v = verifier({
      fetchUrl: () => {
        calls += 1;
        return Promise.resolve(page(`rasad-site-verification=${token}`));
      },
    });
    expect(await v({ ...base, now: new Date("2026-12-12T10:00:00Z") })).toEqual({
      ok: false,
      code: "expired",
    });
    expect(calls).toBe(0);
  });
  it("refuses a bad domain or token before any lookup", async () => {
    const v = verifier({});
    for (const domain of ["localhost", "a b.test", "http://x.test", "x.test/path", "127.0.0.1"]) {
      expect(await v({ ...base, domain }), domain).toEqual({ ok: false, code: "bad_domain" });
    }
    expect(await v({ ...base, token: "short" })).toEqual({ ok: false, code: "bad_domain" });
  });
  it("sameSite accepts the domain and www only", () => {
    expect(sameSite("https://example.test/a", "example.test")).toBe(true);
    expect(sameSite("https://www.example.test/", "example.test")).toBe(true);
    expect(sameSite("https://blog.example.test/", "example.test")).toBe(false);
    expect(sameSite("not a url", "example.test")).toBe(false);
  });
});
