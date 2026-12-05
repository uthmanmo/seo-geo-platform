// Z1.3: provider SDK import rule (addendum ب-1). Third-party provider SDKs may be imported only
// inside packages/providers/src, behind the registry. Everything else (apps, other packages) must
// go through `resolve`, so quota, provenance and the spend rules cannot be bypassed.
// The list is a set of npm package names. Add a name when a provider is chosen. Matching is by
// package name or scope, never by guess.

export const DENIED_PACKAGES: readonly string[] = [
  "openai",
  "@anthropic-ai/sdk",
  "@google/generative-ai",
  "@google/genai",
  "googleapis",
  "google-auth-library",
  "@google-cloud/*",
  "@aws-sdk/*",
  "serpapi",
  "@mistralai/mistralai",
  "cohere-ai",
];

function matches(specifier: string, pattern: string): boolean {
  if (pattern.endsWith("/*")) return specifier.startsWith(pattern.slice(0, -1));
  return specifier === pattern || specifier.startsWith(`${pattern}/`);
}

export function isDeniedSpecifier(
  specifier: string,
  denied: readonly string[] = DENIED_PACKAGES,
): boolean {
  return denied.some((p) => matches(specifier, p));
}

const IMPORT_FORMS = [
  /\bfrom\s*["']([^"']+)["']/g,
  /\bimport\s*["']([^"']+)["']/g,
  /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
  /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
];

/** Every module specifier an ES import, dynamic import or require in `source` names. */
export function importSpecifiers(source: string): string[] {
  const found: string[] = [];
  for (const re of IMPORT_FORMS) {
    for (const m of source.matchAll(re)) if (m[1] !== undefined) found.push(m[1]);
  }
  return found;
}

export function deniedImports(
  source: string,
  denied: readonly string[] = DENIED_PACKAGES,
): string[] {
  return importSpecifiers(source).filter((s) => isDeniedSpecifier(s, denied));
}
