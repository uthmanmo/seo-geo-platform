// Production-safe exports only. The embedded PostgreSQL helper (embedded.ts) is a development
// convenience and is deliberately NOT exported here: import it only from dev scripts and tests.
export { checkCapabilities, type CapabilityReport } from "./capabilities.js";
export {
  createSvHooks,
  monthStartUtc,
  type Queryable,
  type SvHooks,
  type SvHooksOptions,
  type WithTenant,
} from "./sv-usage.js";
