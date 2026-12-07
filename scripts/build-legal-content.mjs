// Builds apps/web/content/legal-draft-ar.json from the owner draft of Dec 7 (docs/legal).
// Only text that can be shown to the public is kept: paragraphs with a fill-in marker, notes
// written for the drafter, and statements about the code or the repository are dropped.
// Nothing is rewritten. Run: node scripts/build-legal-content.mjs  (--check compares only).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(root, "docs/legal/owner-draft-2026-12-07-terms-privacy-faq-ar.md");
const OUT = join(root, "apps/web/content/legal-draft-ar.json");

const MARKER = "TO FILL BEFORE PUBLICATION";
// Words that mark a note to the drafter or a claim about the code, not text for customers.
const INTERNAL = [
  "الشيفرة",
  "المستودع",
  "روجعت",
  "المفحوص",
  "قبل النشر",
  "حدّدوا",
  "أدرجوا",
  "أعدّوا",
  "راجعوا",
  "اذكروا",
  "تحققوا",
  "لا تسمحوا",
  "لا تدّعِ",
  "لا تفسر",
  "يجب استكمال",
  "ينبغي تأكيد",
  "المستشار",
  "هذه المسودة",
  "قرار داخلي",
  "غير منفذ",
  "بيئة الإنتاج",
  "النسخة الفعلية",
];

export function plain(s) {
  return s
    .replace(/\*\*/g, "")
    .replace(/\\([\[\]\\.\-_*#])/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function keep(p) {
  if (p.includes(MARKER)) return false;
  return !INTERNAL.some((w) => p.includes(w));
}

export function build(md) {
  const lines = md.split("\n");
  const docs = { terms: [], privacy: [] };
  let doc = null;
  let section = null;
  let omitted = 0;
  const flushPara = (buf) => {
    if (buf.length === 0 || section === null) return;
    const text = plain(buf.join(" ").replace(/^[-\d.]+\s+/, ""));
    if (text === "") return;
    if (keep(text)) section.paragraphs.push(text);
    else omitted += 1;
  };
  let buf = [];
  for (const line of lines) {
    if (line.startsWith("# ")) {
      flushPara(buf);
      buf = [];
      const h = line.slice(2).trim();
      doc = h === "شروط الاستخدام" ? "terms" : h === "سياسة الخصوصية" ? "privacy" : null;
      section = null;
      continue;
    }
    if (doc === null) continue;
    if (line.startsWith("## ")) {
      flushPara(buf);
      buf = [];
      section = { title: plain(line.slice(3).replace(/^\d+\\?\.\s*/, "")), paragraphs: [] };
      docs[doc].push(section);
      continue;
    }
    if (line.trim() === "" || /^\*\*آخر تحديث/.test(line.trim())) {
      flushPara(buf);
      buf = [];
      continue;
    }
    buf.push(line.trim().replace(/^- /, ""));
  }
  flushPara(buf);
  return { source: "docs/legal/owner-draft-2026-12-07-terms-privacy-faq-ar.md", omitted, ...docs };
}

export function render() {
  return JSON.stringify(build(readFileSync(SRC, "utf8")), null, 2) + "\n";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = render();
  if (process.argv.includes("--check")) {
    if (!existsSync(OUT) || readFileSync(OUT, "utf8") !== out) {
      console.error("legal-content: apps/web/content/legal-draft-ar.json is out of date");
      process.exit(1);
    }
    console.log("legal-content: up to date");
  } else {
    writeFileSync(OUT, out);
    console.log("legal-content: written");
  }
}
