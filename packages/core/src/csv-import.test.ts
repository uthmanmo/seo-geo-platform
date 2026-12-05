import { describe, expect, it } from "vitest";
import {
  CsvError,
  DEFAULT_CSV_LIMITS,
  domainColumn,
  emailColumn,
  importCsv,
  neutraliseFormula,
  parseCsv,
  textColumn,
  type ColumnSpec,
} from "./csv-import.js";

const code = (fn: () => unknown): string => {
  try {
    fn();
    return "ok";
  } catch (e) {
    return e instanceof CsvError ? e.code : "other";
  }
};

describe("parseCsv", () => {
  it("handles quotes, doubled quotes, commas and newlines in cells, CRLF, BOM, blank lines", () => {
    const t = '\uFEFFa,b\r\n"x, y","he said ""hi"""\n\n"line1\nline2",z\n';
    expect(parseCsv(t)).toEqual([
      ["a", "b"],
      ["x, y", 'he said "hi"'],
      ["line1\nline2", "z"],
    ]);
  });
  it("keeps a final row with no trailing newline and empty cells", () => {
    expect(parseCsv("a,b\n,")).toEqual([
      ["a", "b"],
      ["", ""],
    ]);
  });
  it("refuses hostile input with the right code", () => {
    expect(code(() => parseCsv('a\n"open'))).toBe("unterminated_quote");
    expect(code(() => parseCsv("a\u0000b"))).toBe("binary_content");
    expect(code(() => parseCsv(""))).toBe("empty");
    expect(code(() => parseCsv("x".repeat(11), { ...DEFAULT_CSV_LIMITS, maxBytes: 10 }))).toBe(
      "too_large",
    );
    expect(code(() => parseCsv("a\n1\n2\n3", { ...DEFAULT_CSV_LIMITS, maxRows: 2 }))).toBe(
      "too_many_rows",
    );
    expect(code(() => parseCsv("a,b,c", { ...DEFAULT_CSV_LIMITS, maxColumns: 2 }))).toBe(
      "too_many_columns",
    );
    expect(code(() => parseCsv("abcdef", { ...DEFAULT_CSV_LIMITS, maxCellChars: 5 }))).toBe(
      "cell_too_long",
    );
    expect(code(() => parseCsv('"abcdef"', { ...DEFAULT_CSV_LIMITS, maxCellChars: 5 }))).toBe(
      "cell_too_long",
    );
  });
  it("accepts exactly the row limit", () => {
    expect(parseCsv("a\n1\n2", { ...DEFAULT_CSV_LIMITS, maxRows: 2 })).toHaveLength(3);
  });
});

describe("neutraliseFormula", () => {
  it("prefixes formula starters and leaves normal text", () => {
    for (const c of ["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx"])
      expect(neutraliseFormula(c)).toBe(`'${c}`);
    expect(neutraliseFormula("Acme")).toBe("Acme");
    expect(neutraliseFormula("a=b")).toBe("a=b");
  });
});

const spec: ColumnSpec<unknown>[] = [
  { key: "name", headers: ["name", "الاسم"], required: true, parse: textColumn(10) },
  { key: "domain", headers: ["domain", "site"], required: true, parse: domainColumn },
  { key: "email", headers: ["email"], required: false, parse: emailColumn },
];

describe("importCsv", () => {
  it("maps headers (English or Arabic, any case), imports good rows, reports bad ones by line", () => {
    const r = importCsv(
      "الاسم, Site ,Email,notes\nAcme,Acme.com.,A@B.co,x\n,bad.com,,\nToolongname123,ok.com,,\nB,127.0.0.1,,\nC,c.com,nope,\nD,d.sa,,",
      spec,
    );
    expect(r.rows).toEqual([
      { name: "Acme", domain: "acme.com", email: "a@b.co" },
      { name: "D", domain: "d.sa" },
    ]);
    expect(r.errors).toEqual([
      { line: 3, column: "name", reason: "required" },
      { line: 4, column: "name", reason: "too_long" },
      { line: 5, column: "domain", reason: "not_a_domain" },
      { line: 6, column: "email", reason: "not_an_email" },
    ]);
    expect(r.ignoredColumns).toEqual(["notes"]);
  });
  it("fails on a missing required column or duplicate headers", () => {
    expect(code(() => importCsv("name\nA", spec))).toBe("missing_column");
    expect(code(() => importCsv("name,Name,domain\nA,B,c.com", spec))).toBe("duplicate_column");
  });
  it("neutralises formulas in text cells", () => {
    const r = importCsv("name,domain\n=cmd,a.com", spec);
    expect(r.rows[0]).toEqual({ name: "'=cmd", domain: "a.com" });
  });
  it("rejects domains with scheme, path, port, spaces or IPs", () => {
    for (const d of [
      "http://a.com",
      "a.com/x",
      "a.com:80",
      "a b.com",
      "1.2.3.4",
      "localhost",
      "-a.com",
    ]) {
      expect(domainColumn(d)).toEqual({ ok: false, reason: "not_a_domain" });
    }
  });
});
