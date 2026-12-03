"use client";

import { useEffect, useMemo, useState } from "react";

export interface PaletteCommand {
  id: string;
  label: string;
  href: string;
}

export function CommandPalette({
  commands,
  match,
  labels,
}: {
  commands: readonly PaletteCommand[];
  match: (commands: readonly PaletteCommand[], query: string) => readonly PaletteCommand[];
  labels: { placeholder: string; empty: string; shortcutsTitle: string; open: string };
}) {
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [query, setQuery] = useState("");
  const results = useMemo(() => match(commands, query), [commands, match, query]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
        return;
      }
      if (!typing && event.key === "?" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        setHelp(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <>
      <button
        type="button"
        className="ui-button"
        onClick={() => {
          setOpen(true);
        }}
      >
        {labels.open}
      </button>
      {open ? (
        <div className="ui-overlay" role="presentation">
          <div className="ui-dialog" role="dialog" aria-label={labels.placeholder}>
            <input
              role="combobox"
              aria-expanded="true"
              aria-controls="command-list"
              aria-autocomplete="list"
              placeholder={labels.placeholder}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
            />
            <ul id="command-list" role="listbox">
              {results.length === 0 ? (
                <li>{labels.empty.replace("{query}", query)}</li>
              ) : (
                results.map((command) => (
                  <li key={command.id} role="option" aria-selected="false">
                    <a href={command.href}>{command.label}</a>
                  </li>
                ))
              )}
            </ul>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
              }}
            >
              OK
            </button>
          </div>
        </div>
      ) : null}
      {help ? (
        <div className="ui-overlay" role="presentation">
          <div className="ui-dialog" role="dialog" aria-label={labels.shortcutsTitle}>
            <h2>{labels.shortcutsTitle}</h2>
            <ul>
              <li>Ctrl K</li>
              <li>?</li>
            </ul>
            <button
              type="button"
              onClick={() => {
                setHelp(false);
              }}
            >
              OK
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
