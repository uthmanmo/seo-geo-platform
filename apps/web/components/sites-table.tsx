"use client";

import { useState } from "react";
import { BulkBar } from "../../../packages/ui/patterns/data-tools";

export function SitesTable({
  rows,
  archiveLabel,
  canArchive,
}: {
  rows: readonly { id: string; name: string; status: string }[];
  archiveLabel: string;
  canArchive: boolean;
}) {
  const [selected, setSelected] = useState<readonly string[]>([]);
  return (
    <>
      <table>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <input
                  type="checkbox"
                  aria-label={row.name}
                  checked={selected.includes(row.id)}
                  onChange={() => {
                    setSelected((current) =>
                      current.includes(row.id)
                        ? current.filter((id) => id !== row.id)
                        : [...current, row.id],
                    );
                  }}
                />
              </td>
              <td>{row.name}</td>
              <td>{row.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {selected.length > 0 ? (
        <BulkBar
          countLabel={String(selected.length)}
          {...(canArchive ? { actionLabel: archiveLabel } : {})}
        />
      ) : null}
    </>
  );
}
