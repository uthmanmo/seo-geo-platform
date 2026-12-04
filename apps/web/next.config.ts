import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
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
