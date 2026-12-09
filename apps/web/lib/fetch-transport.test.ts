import { describe, expect, it } from "vitest";
import { createFetchTransport } from "./fetch-transport";

const req = (url: string) => ({
  url,
  method: "POST" as const,
  headers: {},
  body: "",
  timeoutMs: 100,
});

describe("fetch transport", () => {
  it("refuses http by default and http to a non-loopback host", async () => {
    await expect(createFetchTransport()(req("http://127.0.0.1:1/x"))).rejects.toThrow(
      "https required",
    );
    await expect(
      createFetchTransport({ allowLoopbackHttp: true })(req("http://example.test/x")),
    ).rejects.toThrow("https required");
  });
  it("refuses credentials in the url and hides the url in errors", async () => {
    await expect(createFetchTransport()(req("https://u:p@example.test/x"))).rejects.toThrow(
      "credentials",
    );
    const err = await createFetchTransport({
      fetchImpl: () => Promise.reject(new Error("boom https://secret.example/key")),
    })(req("https://example.test/x")).catch((e: unknown) => e);
    expect((err as Error).message).toBe("transport: request failed");
  });
  it("caps the body size", async () => {
    const t = createFetchTransport({
      maxBodyBytes: 10,
      fetchImpl: () => Promise.resolve(new Response("x".repeat(50))),
    });
    await expect(t(req("https://example.test/x"))).rejects.toThrow("request failed");
  });
});
