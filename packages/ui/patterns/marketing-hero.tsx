import type { ReactNode } from "react";
import "./marketing-hero.css";

export function MarketingHero({
  brand,
  title,
  actions,
  visual,
}: {
  brand: ReactNode;
  title: string;
  /** The call-to-action row. The caller passes styled buttons or links. */
  actions: ReactNode;
  visual: ReactNode;
}) {
  return (
    <section className="marketing-hero" data-scene="night">
      <h1 className="display">{brand}</h1>
      <p className="lead">{title}</p>
      <p className="actions">{actions}</p>
      {visual}
    </section>
  );
}
