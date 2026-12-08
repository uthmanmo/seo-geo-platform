import type { ReactNode } from "react";
import "./trial-landing.css";

export interface TrialGoalLink {
  id: string;
  label: string;
  href: string;
}

export function TrialLandingView({
  title,
  subtitle,
  cta,
  ctaHref,
  noCard,
  cancelAnytime,
  bilingual,
  goalTitle,
  goals,
  honesty,
  finalCta,
  limitsTitle,
  limits,
  visual,
  login,
  loginHref,
}: {
  title: string;
  subtitle: string;
  cta: string;
  ctaHref: string;
  noCard: string;
  cancelAnytime: string;
  bilingual: string;
  goalTitle: string;
  goals: readonly TrialGoalLink[];
  honesty: string;
  finalCta: string;
  limitsTitle?: string;
  limits?: readonly string[];
  visual: ReactNode;
  login: string;
  loginHref: string;
}): ReactNode {
  return (
    <>
      <section className="trial-hero" data-scene="night">
        <p>
          <a className="trial-login" href={loginHref}>
            {login}
          </a>
        </p>
        <h1>{title}</h1>
        <p className="lead">{subtitle}</p>
        <p>
          <a className="trial-cta" href={ctaHref}>
            {cta}
          </a>
        </p>
        <p>
          {noCard} · {cancelAnytime} · {bilingual}
        </p>
        {visual}
      </section>
      <div className="trial-body">
        <section>
          <h2>{goalTitle}</h2>
          <ul className="trial-goals">
            {goals.map((goal) => (
              <li key={goal.id}>
                <a className="trial-goal-link" href={goal.href}>
                  {goal.label}
                </a>
              </li>
            ))}
          </ul>
        </section>
        <p>{honesty}</p>
        {limitsTitle !== undefined && limits !== undefined && limits.length > 0 ? (
          <section>
            <h2>{limitsTitle}</h2>
            <ul className="trial-limits">
              {limits.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ) : null}
        <section data-proof="empty" />
        <p>
          <a className="trial-cta" href={ctaHref}>
            {finalCta}
          </a>
        </p>
      </div>
    </>
  );
}
