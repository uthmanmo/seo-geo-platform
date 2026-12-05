// Z1.5: CSV import for client data (no OAuth, no network). Pure and bounded.
// Input is untrusted text. The parser follows RFC 4180 (quotes, doubled quotes, CRLF/LF, BOM) with hard
// limits on bytes, rows, columns and cell length. Rows are validated against a caller-given column
// spec. Cells that start with a spreadsheet formula character are neutralised with a leading
// apostrophe, so a later export to a spreadsheet cannot run them. Nothing here writes to a database.

export interface CsvLimits {
  maxBytes: number;
  maxRows: number;
  maxColumns: number;
  maxCellChars: number;
}

/** Engineering limits for hostile input, not product numbers. */
export const DEFAULT_CSV_LIMITS: CsvLimits = {
  maxBytes: 2_000_000,
  maxRows: 5_000,
  maxColumns: 50,
  maxCellChars: 2_000,
};

export type CsvErrorCode =
  | "too_large"
  | "too_many_rows"
  | "too_many_columns"
  | "cell_too_long"
  | "unterminated_quote"
  | "empty"
  | "missing_column"
  | "duplicate_column"
  | "binary_content";

export class CsvError extends Error {
  constructor(
    readonly code: CsvErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "CsvError";
  }
}

/** Parse text into rows of cells. Throws CsvError on limit or format violations. */
export function parseCsv(input: string, limits: CsvLimits = DEFAULT_CSV_LIMITS): string[][] {
  if (Buffer.byteLength(input, "utf8") > limits.maxBytes)
    throw new CsvError("too_large", "file too large");
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000]/.test(text)) throw new CsvError("binary_content", "not a text file");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let sawAny = false;
  const pushCell = (): void => {
    if (cell.length > limits.maxCellChars) throw new CsvError("cell_too_long", "cell too long");
    row.push(cell);
    if (row.length > limits.maxColumns) throw new CsvError("too_many_columns", "too many columns");
    cell = "";
  };
  const pushRow = (): void => {
    pushCell();
    // A line holding a single empty cell is a blank line: skip it.
    if (!(row.length === 1 && row[0] === "")) {
      rows.push(row);
      if (rows.length > limits.maxRows + 1) throw new CsvError("too_many_rows", "too many rows");
    }
    row = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charAt(i);
    sawAny = true;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else inQuotes = false;
      } else {
        cell += ch;
        if (cell.length > limits.maxCellChars) throw new CsvError("cell_too_long", "cell too long");
      }
    } else if (ch === '"' && cell === "") inQuotes = true;
    else if (ch === ",") pushCell();
    else if (ch === "\n") pushRow();
    else if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      pushRow();
    } else {
      cell += ch;
      if (cell.length > limits.maxCellChars) throw new CsvError("cell_too_long", "cell too long");
    }
  }
  if (inQuotes) throw new CsvError("unterminated_quote", "quote not closed");
  if (cell !== "" || row.length > 0) pushRow();
  if (!sawAny || rows.length === 0) throw new CsvError("empty", "no rows");
  return rows;
}

/** Neutralise a leading formula character so a spreadsheet shows the cell as text. */
export function neutraliseFormula(cell: string): string {
  return /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
}

export interface ColumnSpec<T> {
  /** Output key. */
  key: string;
  /** Accepted header names, compared lowercase and trimmed (so Arabic and English headers can both be listed). */
  headers: string[];
  required: boolean;
  /** Return the parsed value, or a short reason string when the cell is invalid. */
  parse: (cell: string) => { ok: true; value: T } | { ok: false; reason: string };
}

export interface RowError {
  /** 1-based line number in the file, header = 1. */
  line: number;
  column: string;
  reason: string;
}

export interface ImportResult {
  rows: Record<string, unknown>[];
  errors: RowError[];
  /** Unknown headers that were ignored. */
  ignoredColumns: string[];
}

const norm = (s: string): string => s.trim().toLowerCase();

/** Map headers to the spec, validate each row. Bad rows are reported, not imported. */
export function importCsv(
  input: string,
  spec: ColumnSpec<unknown>[],
  limits: CsvLimits = DEFAULT_CSV_LIMITS,
): ImportResult {
  const table = parseCsv(input, limits);
  const header = (table[0] ?? []).map(norm);
  const seen = new Set<string>();
  for (const h of header) {
    if (h !== "" && seen.has(h)) throw new CsvError("duplicate_column", "duplicate column");
    seen.add(h);
  }
  const index = new Map<string, number>();
  for (const col of spec) {
    const at = header.findIndex((h) => col.headers.map(norm).includes(h));
    if (at >= 0) index.set(col.key, at);
    else if (col.required) throw new CsvError("missing_column", `missing column: ${col.key}`);
  }
  const used = new Set(index.values());
  const ignoredColumns = header.filter((h, i) => h !== "" && !used.has(i));
  const rows: Record<string, unknown>[] = [];
  const errors: RowError[] = [];
  table.slice(1).forEach((cells, n) => {
    const line = n + 2;
    const out: Record<string, unknown> = {};
    let bad = false;
    for (const col of spec) {
      const at = index.get(col.key);
      const raw = at === undefined ? "" : (cells[at] ?? "").trim();
      if (raw === "") {
        if (col.required) {
          errors.push({ line, column: col.key, reason: "required" });
          bad = true;
        }
        continue;
      }
      const r = col.parse(neutraliseFormula(raw));
      if (r.ok) out[col.key] = r.value;
      else {
        errors.push({ line, column: col.key, reason: r.reason });
        bad = true;
      }
    }
    if (!bad) rows.push(out);
  });
  return { rows, errors, ignoredColumns };
}

export const textColumn =
  (maxChars: number): ColumnSpec<string>["parse"] =>
  (cell) =>
    cell.length <= maxChars ? { ok: true, value: cell } : { ok: false, reason: "too_long" };

/** A bare host name (no scheme, path, port or IP literal). */
export const domainColumn: ColumnSpec<string>["parse"] = (cell) => {
  const d = cell.toLowerCase().replace(/\.$/, "");
  if (d.length > 253 || /^\d+(\.\d+){3}$/.test(d) || d.includes(":"))
    return { ok: false, reason: "not_a_domain" };
  return /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d)
    ? { ok: true, value: d }
    : { ok: false, reason: "not_a_domain" };
};

export const emailColumn: ColumnSpec<string>["parse"] = (cell) =>
  cell.length <= 254 && /^[^\s@'"<>,;]+@[^\s@'"<>,;]+\.[^\s@'"<>,;]{2,}$/.test(cell)
    ? { ok: true, value: cell.toLowerCase() }
    : { ok: false, reason: "not_an_email" };
