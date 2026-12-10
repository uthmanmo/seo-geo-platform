import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Monorepo: trace from the repo root and ship the runtime i18n message catalogs
  // (packages/i18n reads them with readdirSync/readFileSync). Without this the
  // serverless function has no messages and every localized page 500s.
  outputFileTracingRoot: path.join(__dirname, "../../"),
  outputFileTracingIncludes: {
    "/**": ["../../packages/i18n/messages/**/*"],
  },
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    "@seo-geo/i18n",
    "@seo-geo/jobs",
    "@seo-geo/auth",
    "@seo-geo/providers",
    "@seo-geo/tenancy",
  ],
};

export default nextConfig;
