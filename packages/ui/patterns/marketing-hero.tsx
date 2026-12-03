import type { ReactNode } from "react";
import "./marketing-hero.css";

export function MarketingHero({
  brand,
  title,
  startFree,
  startHref,
  checkSite,
  checkHref,
  visual,
}: {
  brand: ReactNode;
  title: string;
  startFree: string;
  startHref: string;
  checkSite: string;
  checkHref: string;
  visual: ReactNode;
}) {
  return (
    <section className="marketing-hero" data-scene="night">
      <h1 className="display">{brand}</h1>
      <p>{title}</p>
      <p>
        <a href={startHref}>{startFree}</a>
        <a href={checkHref}>{checkSite}</a>
      </p>
      {visual}
    </section>
  );
}
