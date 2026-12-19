import { FINDING_META, messageKeyFor } from "@seo-geo/core/audit-report";
import { translate } from "@seo-geo/i18n";
import { describe, expect, it } from "vitest";
import {
  runFailureKey,
  failureKey,
  parseResult,
  siteErrorKey,
  siteVerificationNotice,
  statusKey,
} from "./sites-view";

describe("sites view helpers", () => {
  it("maps only known error values", () => {
    expect(siteErrorKey("duplicate")).toBe("sites.duplicate");
    expect(siteErrorKey("rateLimited")).toBe("sites.error.rateLimited");
    expect(siteErrorKey("<script>")).toBeNull();
    expect(siteErrorKey(undefined)).toBeNull();
  });
  it("maps statuses, results and failure codes", () => {
    expect(statusKey("pending")).toBe("sites.status.unverified");
    expect(statusKey("verified")).toBe("sites.status.verified");
    expect(parseResult("failed")).toBe("failed");
    expect(parseResult("x")).toBeNull();
    expect(failureKey("dns_failed")).toBe("sites.verify.failure.dns_failed");
    expect(failureKey("../x")).toBeNull();
  });
  it("maps run failure codes, unknown ones to the generic text", () => {
    expect(runFailureKey("robots_unreachable")).toBe("audit.page.failure.robots_unreachable");
    expect(runFailureKey("insufficient_credits")).toBe("audit.page.failure.insufficient_credits");
    expect(runFailureKey("timed_out")).toBe(runFailureKey("time_limit"));
    expect(runFailureKey("whatever")).toBe("audit.page.failure.unknown");
    expect(runFailureKey(null)).toBe("audit.page.failure.unknown");
  });
  it("every key the audit screens can use resolves to real text in English and Arabic", () => {
    const keys = [
      ...Object.keys(FINDING_META).map(messageKeyFor),
      messageKeyFor("http_status_404"),
      messageKeyFor("fetch_timeout"),
      messageKeyFor("weird"),
      ...["high", "medium", "low", "info"].map((s) => `audit.severity.${s}`),
      runFailureKey("runner_error"),
      runFailureKey("nope"),
      ...["site_not_verified", "bad_domain", "robots_unreachable", "start_disallowed"].map(
        runFailureKey,
      ),
    ];
    for (const lang of ["en", "ar"] as const) {
      for (const key of keys) {
        const text = translate(lang, key);
        expect(text, `${lang} ${key}`).not.toBe(key);
        expect(text.length).toBeGreaterThan(1);
      }
    }
  });
});

describe("siteVerificationNotice", () => {
  const checkedAt = new Date("2026-12-18T00:00:00Z");
  const success = { status: "verified", failureCode: null, checkedAt } as const;
  it("only confirms a persisted current success on a verified site", () => {
    expect(siteVerificationNotice("verified", success, "verified")).toEqual({
      result: "verified",
      failure: null,
    });
    expect(siteVerificationNotice("archived", success, "verified")).toBeNull();
    expect(siteVerificationNotice("pending", success, "verified")).toBeNull();
    expect(
      siteVerificationNotice(
        "verified",
        { ...success, status: "pending", checkedAt: null },
        "verified",
      ),
    ).toBeNull();
    expect(siteVerificationNotice("verified", null, "verified")).toBeNull();
  });
  it("uses the reason from the latest stored check and distinguishes a domain in use", () => {
    expect(
      siteVerificationNotice(
        "verified",
        { status: "failed", failureCode: "mismatch", checkedAt },
        "failed",
      ),
    ).toEqual({ result: "failed", failure: "sites.verify.failure.mismatch" });
    const claimed = {
      status: "failed",
      failureCode: "domain_already_verified",
      checkedAt,
    } as const;
    expect(siteVerificationNotice("pending", claimed, "failed")).toBeNull();
    expect(siteVerificationNotice("pending", claimed, "domain_already_verified")).toEqual({
      result: "domain_already_verified",
      failure: null,
    });
    expect(
      siteVerificationNotice(
        "pending",
        { status: "expired", failureCode: "expired", checkedAt },
        "expired",
      ),
    ).toEqual({ result: "expired", failure: "sites.verify.failure.expired" });
  });
});
