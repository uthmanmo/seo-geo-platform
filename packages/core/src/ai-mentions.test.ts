import { describe, expect, it } from "vitest";
import {
  detectMentions,
  normalizeForMatch,
  summarizeMentions,
  type MentionSampleInput,
  type MentionTarget,
} from "./ai-mentions.js";

const target: MentionTarget = {
  brandNames: ["Rasad", "رصد"],
  domains: ["rasad.example", "https://www.example-store.test/"],
};
const sample = (
  text: string,
  citations: string[] = [],
  sources: string[] = [],
): MentionSampleInput => ({
  text,
  citations: citations.map((url) => ({ url })),
  sources,
});

describe("normalizeForMatch", () => {
  it("folds case, Arabic diacritics, tatweel, alef and ya variants, and digits", () => {
    expect(normalizeForMatch("  RaSad  ")).toBe("rasad");
    expect(normalizeForMatch("أَحْمَد")).toBe("احمد");
    expect(normalizeForMatch("إسلام آمن")).toBe("اسلام امن");
    expect(normalizeForMatch("رصـــد")).toBe("رصد");
    expect(normalizeForMatch("على")).toBe("علي");
    expect(normalizeForMatch("٢٠٢٦ ۱۲")).toBe("2026 12");
  });
});

describe("brand name in text", () => {
  it("matches a Latin name on word boundaries, any case", () => {
    expect(detectMentions(target, sample("Try RASAD for audits.")).nameInText).toBe(true);
    expect(detectMentions(target, sample("Rasad, the tool")).nameInText).toBe(true);
    expect(detectMentions(target, sample("rasadi and unrasad")).nameInText).toBe(false);
  });
  it("matches an Arabic name, with a prefix, a diacritic or tatweel", () => {
    expect(detectMentions(target, sample("أنصح بـ رصد لفحص المواقع")).nameInText).toBe(true);
    expect(detectMentions(target, sample("استخدم برصد")).nameInText).toBe(true);
    expect(detectMentions(target, sample("في الرَّصْد")).nameInText).toBe(true);
    expect(detectMentions(target, sample("رصـــد")).nameInText).toBe(true);
  });
  it("does not match the Arabic name inside a longer word", () => {
    expect(detectMentions(target, sample("مرصد الأرصاد")).nameInText).toBe(false);
    expect(detectMentions(target, sample("رصدت الحالة")).nameInText).toBe(false);
  });
  it("reports which given names matched, in the caller's order", () => {
    const r = detectMentions(target, sample("رصد and Rasad"));
    expect(r.matchedNames).toEqual(["Rasad", "رصد"]);
  });
  it("ignores names under 2 characters and an empty list", () => {
    expect(
      detectMentions({ brandNames: ["R", ""], domains: [] }, sample("R is a letter")).mentioned,
    ).toBe(false);
    expect(detectMentions({ brandNames: [], domains: [] }, sample("anything")).mentioned).toBe(
      false,
    );
  });
  it("handles an empty answer", () => {
    const r = detectMentions(target, sample(""));
    expect(r).toEqual({
      nameInText: false,
      domainInText: false,
      cited: false,
      listed: false,
      mentioned: false,
      matchedNames: [],
    });
  });
});

describe("domain in text", () => {
  it("matches the host written out, inside a link, and a subdomain", () => {
    expect(detectMentions(target, sample("see example-store.test")).domainInText).toBe(true);
    expect(
      detectMentions(target, sample("(https://www.example-store.test/dates)")).domainInText,
    ).toBe(true);
    expect(detectMentions(target, sample("shop.example-store.test is open")).domainInText).toBe(
      true,
    );
  });
  it("does not match a look-alike host", () => {
    expect(detectMentions(target, sample("visit notexample-store.test")).domainInText).toBe(false);
    expect(detectMentions(target, sample("example-store.test.evil.example")).domainInText).toBe(
      false,
    );
    expect(detectMentions(target, sample("example-store.testing")).domainInText).toBe(false);
  });
  it("ignores a domain without a dot", () => {
    expect(
      detectMentions({ brandNames: [], domains: ["localhost"] }, sample("localhost")).mentioned,
    ).toBe(false);
  });
});

describe("cited and listed", () => {
  it("a cited site URL counts as mentioned even when the text never names the brand", () => {
    const r = detectMentions(
      target,
      sample("Dates are sold in Jeddah.", ["https://www.example-store.test/a?utm_source=x"]),
    );
    expect(r.cited).toBe(true);
    expect(r.mentioned).toBe(true);
    expect(r.nameInText).toBe(false);
  });
  it("a consulted-only URL is listed, not mentioned", () => {
    const r = detectMentions(
      target,
      sample("Dates are sold in Jeddah.", [], ["https://rasad.example/page"]),
    );
    expect(r.listed).toBe(true);
    expect(r.cited).toBe(false);
    expect(r.mentioned).toBe(false);
  });
  it("a look-alike host is not the site, and a non-http URL is ignored", () => {
    const r = detectMentions(
      target,
      sample("x", ["https://rasad.example.evil.test/a", "ftp://rasad.example/a", "not a url"]),
    );
    expect(r.cited).toBe(false);
  });
});

describe("summarizeMentions", () => {
  const yes = detectMentions(
    target,
    sample("Rasad", ["https://rasad.example/"], ["https://rasad.example/"]),
  );
  const no = detectMentions(target, sample("nothing"));
  const listedOnly = detectMentions(target, sample("nothing", [], ["https://rasad.example/"]));
  it("counts N of 3 over returned samples", () => {
    expect(summarizeMentions(3, [yes, no, listedOnly])).toEqual({
      requested: 3,
      returned: 3,
      mentionedIn: 1,
      citedIn: 1,
      listedIn: 2,
      state: "complete",
    });
  });
  it("a missing sample is not a miss: state is partial", () => {
    const s = summarizeMentions(3, [yes, no]);
    expect(s.returned).toBe(2);
    expect(s.state).toBe("partial");
  });
  it("nothing returned is no_data, not zero mentions", () => {
    expect(summarizeMentions(3, []).state).toBe("no_data");
  });
  it("a tracked run is 1 of 1", () => {
    expect(summarizeMentions(1, [no])).toMatchObject({
      requested: 1,
      returned: 1,
      mentionedIn: 0,
      state: "complete",
    });
  });
  it("rejects bad input", () => {
    expect(() => summarizeMentions(0, [])).toThrow(RangeError);
    expect(() => summarizeMentions(1, [yes, no])).toThrow(RangeError);
  });
});
