import type { ReactNode } from "react";
import "./data-tools.css";

export interface FilterChip {
  id: string;
  label: string;
  href: string;
}

export function FilterBar({
  searchLabel,
  query,
  chips,
  clearLabel,
  clearHref,
}: {
  searchLabel: string;
  query: string;
  chips: readonly FilterChip[];
  clearLabel?: string;
  clearHref?: string;
}) {
  return (
    <search className="ui-filter-bar">
      <input aria-label={searchLabel} defaultValue={query} />
      <ul>
        {chips.map((chip) => (
          <li key={chip.id}>
            <a href={chip.href}>{chip.label}</a>
          </li>
        ))}
      </ul>
      {clearLabel !== undefined && clearHref !== undefined ? (
        <a href={clearHref}>{clearLabel}</a>
      ) : null}
    </search>
  );
}

export function BulkBar({
  countLabel,
  actionLabel,
  onAction,
}: {
  countLabel: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="ui-bulk-bar" role="region" aria-label={countLabel}>
      <p>{countLabel}</p>
      {actionLabel !== undefined ? (
        <button type="button" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

export interface AuditEvent {
  id: string;
  summary: string;
}

export function AuditTrail({
  title,
  events,
}: {
  title: string;
  events: readonly AuditEvent[];
}): ReactNode {
  return (
    <section>
      <h2>{title}</h2>
      <ol>
        {events.map((event) => (
          <li key={event.id}>{event.summary}</li>
        ))}
      </ol>
    </section>
  );
}
