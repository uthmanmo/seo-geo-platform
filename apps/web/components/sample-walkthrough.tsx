import { translate } from "@seo-geo/i18n";
import type { AppLocale } from "../lib/locale";
import "./sample-walkthrough.css";

const examples = [
  { key: "audit", summary: "marketing.tools.audit.title", levels: [5, 3, 4, 2, 1] },
  { key: "rank", summary: "marketing.tools.rank.title", levels: [1, 2, 2, 4, 5] },
  { key: "ai", summary: "marketing.tools.ai.title", levels: [3, 1, 2, 4, 3] },
] as const;

/** Local fictional data only. Native disclosures work with keyboard and without JavaScript. */
export function SampleWalkthrough({ lang }: { lang: AppLocale }) {
  const t = (key: string) => translate(lang, key);
  return (
    <div
      data-sample-walkthrough=""
      aria-labelledby="home-walkthrough-title"
      className="flex min-w-0 flex-col gap-3 rounded-prism-card border border-prism-border bg-prism-bg p-4 sm:p-5"
    >
      <h3 id="home-walkthrough-title" className="m-0 text-xl font-semibold">
        {t("marketing.walkthrough.title")}
      </h3>
      <p data-demo-disclaimer="" className="m-0 text-sm text-prism-muted">
        {t("marketing.walkthrough.disclaimer")}
      </p>
      {examples.map(({ key, summary, levels }, index) => (
        <details
          key={key}
          name="rasad-sample-walkthrough"
          open={index === 0}
          className="rounded-prism-input border border-prism-border bg-prism-track px-3 py-2 open:border-prism-accent"
        >
          <summary className="cursor-pointer rounded-prism-button px-1 py-2 text-sm font-semibold hover:text-prism-accent motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-prism-accent">
            {t(summary)}
          </summary>
          <div className="grid min-w-0 items-center gap-3 px-1 pb-3 sm:grid-cols-2">
            <p className="m-0 text-sm leading-relaxed text-prism-muted">
              {t(`marketing.walkthrough.${key}`)}
            </p>
            <svg
              aria-hidden="true"
              viewBox="0 0 120 42"
              className="h-20 w-full max-w-52 fill-prism-accent"
              focusable="false"
            >
              {levels.map((level, position) => (
                <rect
                  key={position}
                  x={position * 24 + 4}
                  y={42 - level * 8}
                  width="16"
                  height={level * 8}
                  rx="3"
                />
              ))}
            </svg>
          </div>
        </details>
      ))}
    </div>
  );
}
