// Visitor country detection, approved by the owner on 2026-12-08 (docs/STATE.md): the country is
// determined automatically from the hosting platform's geo header, never from user input. Both
// common platform headers are read; anything that is not a clean ISO alpha-2 code is dropped.
const ISO_ALPHA2 = /^[a-z]{2}$/;

/** Reads the platform geo header (Vercel's x-vercel-ip-country or Cloudflare's cf-ipcountry). */
export function visitorCountry(get: (name: string) => string | null): string | null {
  for (const name of ["x-vercel-ip-country", "cf-ipcountry"]) {
    const value = get(name)?.trim().toLowerCase() ?? null;
    if (value !== null && ISO_ALPHA2.test(value)) return value;
  }
  return null;
}
