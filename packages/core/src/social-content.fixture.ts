interface Scope {
  workspaceId: string;
  campaignId: string;
  userId: string;
}
interface Brief extends Scope {
  revision: number;
  locale: string;
  format: string;
  goal: string;
  audience: string;
  evidence: string | null;
}
const copy = {
  en: {
    introduce: "Welcome to this introduction.",
    explain: "If you are new here, we will show how it works.",
    script: "Opening scene: ",
    evidence: "This example uses fictional data for illustration.",
  },
  ar: {
    introduce: "أهلاً بكم في هذه المقدمة.",
    explain: "لمن يتعرّف علينا الآن، نعرض طريقة الاستخدام.",
    script: "المشهد الأول: ",
    evidence: "المثال هنا توضيحي ومن بيانات وهمية.",
  },
} as const;

/** Deterministic, unmounted sample. Accepts only synthetic brief codes, never model prompts. */
export function suggestFictionalSocialContent(scope: Scope, brief: Brief) {
  const { workspaceId, campaignId, userId } = scope;
  const { revision, locale, format, goal, audience, evidence } = brief;
  if (
    !workspaceId ||
    !campaignId ||
    !userId ||
    brief.workspaceId !== workspaceId ||
    brief.campaignId !== campaignId ||
    brief.userId !== userId ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    (locale !== "en" && locale !== "ar") ||
    (format !== "post" && format !== "short_script") ||
    (goal !== "introduce" && goal !== "explain") ||
    audience !== "new_visitors" ||
    (evidence !== null && evidence !== "fictional_preview")
  )
    return null;
  const labels = copy[locale];
  return {
    workspaceId,
    campaignId,
    userId,
    revision,
    locale,
    format,
    goal,
    audience,
    source: "fictional_fixture",
    status: "draft",
    lines: [
      {
        slot: "opening",
        state: "text",
        text: (format === "short_script" ? labels.script : "") + labels[goal],
      },
      evidence === null
        ? { slot: "evidence", state: "missing", text: null }
        : { slot: "evidence", state: "fictional", text: labels.evidence },
    ],
  } as const;
}
