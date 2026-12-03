const claimed = new Set<string>();

/** Returns true only the first time a milestone id is claimed in this session. */
export function claimCelebration(id: string): boolean {
  if (claimed.has(id)) return false;
  claimed.add(id);
  return true;
}

export function resetCelebrations(): void {
  claimed.clear();
}
