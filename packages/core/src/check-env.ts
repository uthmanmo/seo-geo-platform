import { AUDIT_CRAWL_ENABLED } from "./audit-job.ts";
import { CrawlerConfigError, readCrawlerConfig } from "./crawler-config.ts";
import { EnvValidationError, loadEnv } from "./env.ts";

// App boot guard: exits 1 with variable names only when the environment is invalid.
try {
  const env = loadEnv();
  const on = Object.entries(env.features)
    .filter(([, enabled]) => enabled)
    .map(([name]) => name);
  // Crawler settings (WO-P1-01D): checked when present, required only when crawling is on.
  readCrawlerConfig(process.env, AUDIT_CRAWL_ENABLED);
  console.log(
    `env ok (NODE_ENV=${env.NODE_ENV}, optional integrations on: ${on.length > 0 ? on.join(", ") : "none"})`,
  );
} catch (e) {
  if (e instanceof EnvValidationError || e instanceof CrawlerConfigError) {
    console.error(e.message);
    process.exit(1);
  }
  throw e;
}
