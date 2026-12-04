import type { QueueOverview } from "@seo-geo/jobs/overview";

export interface JobsTableLabels {
  queue: string;
  queued: string;
  running: string;
  succeeded: string;
  failed: string;
  dead: string;
  empty: string;
}

export function JobsTable({ rows, labels }: { rows: QueueOverview[]; labels: JobsTableLabels }) {
  if (rows.length === 0) return <p>{labels.empty}</p>;
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">{labels.queue}</th>
          <th scope="col">{labels.queued}</th>
          <th scope="col">{labels.running}</th>
          <th scope="col">{labels.succeeded}</th>
          <th scope="col">{labels.failed}</th>
          <th scope="col">{labels.dead}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.queue} data-dead={row.dead > 0 ? "true" : undefined}>
            <th scope="row" dir="ltr">
              {row.queue}
            </th>
            <td>{row.queued}</td>
            <td>{row.running}</td>
            <td>{row.succeeded}</td>
            <td>{row.failed}</td>
            <td>{row.dead}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
