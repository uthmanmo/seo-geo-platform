import type { ReactNode } from "react";
import "./marketing-hero.css";

export function MarketingHero({
  brand,
  title,
  actions,
  visual,
  headingLevel = "h1",
}: {
  brand: ReactNode;
  title: string;
  /** The call-to-action row. The caller passes styled buttons or links. */
  actions: ReactNode;
  visual: ReactNode;
  /** The brand line is the page heading by default; a page with its own h1 passes "h2". */
  headingLevel?: "h1" | "h2";
}) {
  const Heading = headingLevel;
  return (
    <section className="marketing-hero" data-scene="night">
      <Heading className="display">{brand}</Heading>
      <p className="lead">{title}</p>
      <p className="actions">{actions}</p>
      {visual}
    </section>
  );
}
