import type { TrialApiView } from "./trial-banner";

/**
 * Returns the real trial state for the signed-in workspace.
 * No trial data source exists yet, so this returns null and the banner stays hidden.
 * Wiring to real data is an open item in docs/STATE.md.
 */
export function getTrialState(): Promise<TrialApiView | null> {
  return Promise.resolve(null);
}
