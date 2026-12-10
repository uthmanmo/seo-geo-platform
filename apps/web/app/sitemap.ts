import type { MetadataRoute } from "next";
import { appOrigin } from "../lib/site-origin";

export const dynamic = "force-dynamic";

// Only pages that are public and not behind sign-in. Each has an Arabic and an English URL.
const PUBLIC_PATHS = ["", "/free-trial", "/mcp", "/free-audit"] as const;
const LANGS = ["ar", "en"] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = appOrigin();
  return PUBLIC_PATHS.flatMap((path) =>
    LANGS.map((lang) => ({
      url: `${origin}/${lang}${path}`,
      alternates: {
        languages: Object.fromEntries(LANGS.map((l) => [l, `${origin}/${l}${path}`])),
      },
    })),
  );
}
