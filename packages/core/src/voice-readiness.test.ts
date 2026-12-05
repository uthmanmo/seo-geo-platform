import { describe, expect, it } from "vitest";
import { auditHtml } from "./html-audit.js";
import { auditVoice } from "./voice-readiness.js";

const ld = (o: object): string =>
  `<script type="application/ld+json">${JSON.stringify(o)}</script>`;

describe("auditVoice", () => {
  it("reports nothing without JSON-LD or for unrelated types", () => {
    expect(auditVoice("<p>x</p>")).toEqual([]);
    expect(auditVoice(ld({ "@type": "Organization", name: "n" }))).toEqual([]);
  });
  it("reports an article without Speakable, and accepts one with it", () => {
    expect(auditVoice(ld({ "@type": "Article", headline: "h" }))).toEqual([
      { code: "voice_no_speakable" },
    ]);
    const ok = {
      "@type": "Article",
      speakable: { "@type": "SpeakableSpecification", cssSelector: ["h1"] },
    };
    expect(auditVoice(ld(ok))).toEqual([]);
    expect(
      auditVoice(
        ld({ "@graph": [{ "@type": "BlogPosting" }, { "@type": "SpeakableSpecification" }] }),
      ),
    ).toEqual([]);
  });
  it("lists missing phone, address and opening hours on a local business", () => {
    const f = auditVoice(ld({ "@type": "Restaurant", name: "مطعم" }));
    expect(f.map((x) => x.detail)).toEqual(["telephone", "address", "openingHours"]);
    const full = {
      "@type": ["LocalBusiness"],
      telephone: "+966500000000",
      address: { "@type": "PostalAddress", addressLocality: "Jeddah" },
      openingHoursSpecification: [{ "@type": "OpeningHoursSpecification" }],
    };
    expect(auditVoice(ld(full))).toEqual([]);
  });
  it("is wired into auditHtml", () => {
    const html = `<html lang=en><head><title>t</title>${ld({ "@type": "Dentist" })}</head><body></body></html>`;
    expect(auditHtml(html, "https://a.example.test/").findings.map((f) => f.code)).toContain(
      "voice_local_missing_property",
    );
  });
});
