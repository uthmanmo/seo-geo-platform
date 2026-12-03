export function TrialBanner({
  dismissed,
  onDismiss,
  daysLabel,
  remainingLabel,
  meterLabel,
  seePlans,
  seePlansHref,
  closeLabel,
  limit,
  upgrade,
  notNow,
  endedTitle,
  endedBody,
}: {
  dismissed: boolean;
  onDismiss: () => void;
  daysLabel: string;
  remainingLabel: string;
  meterLabel: string;
  seePlans: string;
  seePlansHref: string;
  closeLabel: string;
  limit?: string;
  upgrade?: string;
  notNow?: string;
  endedTitle?: string;
  endedBody?: string;
}) {
  if (dismissed) return null;
  return (
    <div role="region" aria-label={meterLabel}>
      {endedTitle !== undefined ? <h2>{endedTitle}</h2> : <p>{daysLabel}</p>}
      {endedBody !== undefined ? <p>{endedBody}</p> : null}
      <p>
        {meterLabel} {remainingLabel}
      </p>
      {limit !== undefined ? <p role="status">{limit}</p> : null}
      {upgrade !== undefined ? <p>{upgrade}</p> : null}
      <a href={seePlansHref}>{seePlans}</a>
      {notNow !== undefined ? (
        <button type="button" onClick={onDismiss}>
          {notNow}
        </button>
      ) : null}
      <button type="button" onClick={onDismiss}>
        {closeLabel}
      </button>
    </div>
  );
}
