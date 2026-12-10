import { translate } from "@seo-geo/i18n";
import type { AppLocale } from "../lib/locale";
import "./radar-section.css";

const PINS = [
  { key: "chipQuery", className: "radar-section__pin--a" },
  { key: "chipRank", className: "radar-section__pin--b" },
  { key: "chipAi", className: "radar-section__pin--c" },
] as const;

/**
 * Dark radar section (v3 spec section 2). Server-rendered static first frame; the sweep is a CSS
 * animation, off under reduced motion. The three pins are examples and say so. Identical in both themes.
 */
export function RadarSection({
  lang,
  signupHref,
  liveDemoHref,
}: {
  lang: AppLocale;
  signupHref: string;
  liveDemoHref: string;
}) {
  const t = (key: string): string => translate(lang, key);
  return (
    <section aria-labelledby="radar-title" className="radar-section">
      <div className="radar-section__inner">
        <div className="radar-section__copy">
          <span className="radar-section__chip">{t("marketing.radar.chip")}</span>
          <h2 data-reveal="0" id="radar-title" className="radar-section__title">
            {t("marketing.radar.title1")}{" "}
            <span className="radar-section__title-accent">{t("marketing.radar.title2")}</span>
          </h2>
          <p className="radar-section__body">{t("marketing.radar.subtitle")}</p>
          <div className="radar-section__actions">
            <a href={signupHref} className="radar-section__button radar-section__button--solid">
              {t("marketing.cta.startFree")}
            </a>
            <a href={liveDemoHref} className="radar-section__button radar-section__button--outline">
              {t("marketing.cta.liveDemo")}
            </a>
          </div>
        </div>
        <div className="radar-section__visual" data-reveal="1">
          <div className="radar-section__sweep-frame" aria-hidden="true">
            <div className="radar-section__sweep" />
          </div>
          <svg
            className="radar-section__svg"
            viewBox="0 0 200 200"
            role="img"
            aria-label={t("marketing.radar.svgLabel")}
          >
            <circle cx="100" cy="100" r="92" />
            <circle cx="100" cy="100" r="62" />
            <circle cx="100" cy="100" r="32" />
            <circle cx="100" cy="100" r="3" style={{ fill: "var(--radar-mint)", stroke: "none" }} />
          </svg>
          {PINS.map((pin) => (
            <div key={pin.key} className={`radar-section__pin ${pin.className}`}>
              <span className="radar-section__pin-label">{t("marketing.radar.example")}</span>
              <span>{t(`marketing.radar.${pin.key}`)}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
