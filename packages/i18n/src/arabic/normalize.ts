/**
 * Matching-only Arabic normalization. Never use this on text that is shown to a user.
 * Displayed Arabic must keep hamza, ta marbuta, alef maqsura, and diacritics.
 */

export interface NormalizeOptions {
  /** Fold ة to ه. Default keeps ة. */
  taMarbuta?: "keep" | "ha";
  /** Digit fold. Default converts Arabic-Indic digits to Latin for matching. */
  digits?: "latin" | "arab" | "keep";
}

const ALEF_VARIANTS = /[\u0623\u0625\u0622\u0671]/g;
const ALEF_MAQSURA = /\u0649/g;
const TATWEEL = /\u0640/g;
const DIACRITICS = /[\u064B-\u065F\u0670]/g;
const ARABIC_INDIC = /[\u0660-\u0669]/g;
const EXTENDED_ARABIC_INDIC = /[\u06F0-\u06F9]/g;

function toLatinDigit(char: string, zero: number): string {
  return String(char.charCodeAt(0) - zero);
}

function toArabicIndicDigit(char: string): string {
  return String.fromCharCode(0x0660 + Number(char));
}

/** Stable matching form. `normalizeArabic(normalizeArabic(s, o), o) === normalizeArabic(s, o)`. */
export function normalizeArabic(input: string, options: NormalizeOptions = {}): string {
  const taMarbuta = options.taMarbuta ?? "keep";
  const digits = options.digits ?? "latin";
  let out = input.normalize("NFC");
  out = out.replace(DIACRITICS, "");
  out = out.replace(ALEF_VARIANTS, "\u0627");
  out = out.replace(ALEF_MAQSURA, "\u064A");
  out = out.replace(TATWEEL, "");
  if (taMarbuta === "ha") out = out.replace(/\u0629/g, "\u0647");
  if (digits === "latin") {
    out = out.replace(ARABIC_INDIC, (char) => toLatinDigit(char, 0x0660));
    out = out.replace(EXTENDED_ARABIC_INDIC, (char) => toLatinDigit(char, 0x06f0));
  } else if (digits === "arab") {
    out = out.replace(EXTENDED_ARABIC_INDIC, (char) =>
      String.fromCharCode(0x0660 + (char.charCodeAt(0) - 0x06f0)),
    );
    out = out.replace(/[0-9]/g, toArabicIndicDigit);
  }
  return out;
}
