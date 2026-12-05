// Z3.9 (C7): voice readiness facts from signals the page already carries. Pure: HTML in, no
// network. The word is READINESS: nothing here measures voice search or says any assistant uses
// these signals. Speakable support depends on the assistant and region (TO VERIFY), so a missing
// Speakable is an info-level fact on article pages, not a defect. For a local business node the
// facts are the properties a "near me" answer needs: telephone, address, opening hours. Mobile
// viewport is already an audit finding (viewport_missing) and is not repeated.

import { jsonLdNodes, nodeTypes } from "./structured-data.ts";

export type VoiceFindingCode = "voice_no_speakable" | "voice_local_missing_property";

export interface VoiceFinding {
  code: VoiceFindingCode;
  detail?: string;
}

const ARTICLE = new Set(["Article", "NewsArticle", "BlogPosting"]);
/** schema.org local business types (a short provisional list; subtypes beyond it are not read). */
const LOCAL = new Set([
  "LocalBusiness",
  "Restaurant",
  "Store",
  "MedicalBusiness",
  "Dentist",
  "AutoRepair",
  "BeautySalon",
  "HealthClub",
  "LodgingBusiness",
  "Hotel",
  "FoodEstablishment",
  "ProfessionalService",
]);

const present = (v: unknown): boolean =>
  v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0);

export function auditVoice(html: string): VoiceFinding[] {
  const nodes = jsonLdNodes(html);
  if (nodes.length === 0) return [];
  const out: VoiceFinding[] = [];
  const hasArticle = nodes.some((n) => nodeTypes(n).some((t) => ARTICLE.has(t)));
  const hasSpeakable = nodes.some(
    (n) => present(n.speakable) || nodeTypes(n).includes("SpeakableSpecification"),
  );
  if (hasArticle && !hasSpeakable) out.push({ code: "voice_no_speakable" });
  for (const n of nodes) {
    if (!nodeTypes(n).some((t) => LOCAL.has(t))) continue;
    for (const prop of ["telephone", "address"]) {
      if (!present(n[prop])) out.push({ code: "voice_local_missing_property", detail: prop });
    }
    if (!present(n.openingHours) && !present(n.openingHoursSpecification))
      out.push({ code: "voice_local_missing_property", detail: "openingHours" });
  }
  const seen = new Set<string>();
  return out.filter((f) => {
    const k = `${f.code}:${f.detail ?? ""}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
