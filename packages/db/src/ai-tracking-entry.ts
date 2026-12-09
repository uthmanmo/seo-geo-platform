// Narrow entry for the web app's scheduled drain (`@seo-geo/db/ai-tracking`). Same reason as sites-entry.ts:
// the full index uses `.js` specifiers the Next.js bundler does not rewrite.
export { listTrackingWorkspaces, type TrackingWorkspace } from "./ai-tracking-workspaces.ts";
export type { Queryable } from "./sv-usage.ts";
