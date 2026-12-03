import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CommandPalette, type PaletteCommand } from "./command-palette";

const commands: PaletteCommand[] = [
  { id: "today", label: "Today", href: "/today" },
  { id: "sites", label: "Sites", href: "/sites" },
];

const labels = {
  placeholder: "Search",
  empty: 'No results for "{query}".',
  shortcutsTitle: "Shortcuts",
  open: "Open commands",
};

describe("CommandPalette", () => {
  it("opens with Ctrl+K and lists commands in a combobox", () => {
    render(
      <CommandPalette
        commands={commands}
        match={(items, query) => items.filter((item) => item.label.includes(query))}
        labels={labels}
      />,
    );
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(screen.getByRole("combobox")).toBeInTheDocument();
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Today" })).toBeInTheDocument();
  });

  it("opens the shortcut sheet with ?", () => {
    render(<CommandPalette commands={commands} match={(items) => items} labels={labels} />);
    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: "Shortcuts" })).toBeInTheDocument();
  });
});
