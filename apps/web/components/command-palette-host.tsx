"use client";

import { CommandPalette } from "../../../packages/ui/patterns/command-palette";
import { APP_COMMANDS, matchCommands, visibleCommands } from "../lib/commands";

export function CommandPaletteHost({
  granted,
  labels,
}: {
  granted: readonly string[];
  labels: { placeholder: string; empty: string; shortcutsTitle: string; open: string };
}) {
  const commands = visibleCommands(APP_COMMANDS, new Set(granted));
  return <CommandPalette commands={commands} match={matchCommands} labels={labels} />;
}
