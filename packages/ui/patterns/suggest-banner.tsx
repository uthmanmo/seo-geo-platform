export function SuggestBanner({
  title,
  switchLabel,
  stayLabel,
  onSwitch,
  onStay,
}: {
  title: string;
  switchLabel: string;
  stayLabel: string;
  onSwitch: () => void;
  onStay: () => void;
}) {
  return (
    <div role="region" aria-label={title}>
      <p>{title}</p>
      <button type="button" onClick={onSwitch}>
        {switchLabel}
      </button>
      <button type="button" onClick={onStay}>
        {stayLabel}
      </button>
    </div>
  );
}
