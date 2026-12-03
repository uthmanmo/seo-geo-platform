// Production-safe exports only. The embedded PostgreSQL helper (embedded.ts) is a development
// convenience and is deliberately NOT exported here: import it only from dev scripts and tests.
export { checkCapabilities, type CapabilityReport } from "./capabilities.js";
