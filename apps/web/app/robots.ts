import type { MetadataRoute } from "next";
import { appOrigin } from "../lib/site-origin";

export const dynamic = "force-dynamic";

// Public pages may be read; signed-in, admin and API paths are not for crawlers. No crawler is
// named or blocked here: that is an owner decision, and nothing here turns on the audit crawl.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/ar", "/en", "/ar/free-trial", "/en/free-trial"],
        disallow: [
          "/api/",
          "/ar/w/",
          "/en/w/",
          "/ar/admin",
          "/en/admin",
          "/ar/onboarding",
          "/en/onboarding",
        ],
      },
    ],
    sitemap: `${appOrigin()}/sitemap.xml`,
  };
}
