import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

const EMBEDDED_PG_BAN = {
  name: "embedded-postgres",
  message:
    "embedded-postgres is a development convenience. Only packages/db/src/embedded.ts may import it.",
};

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.turbo/**",
      "tmp/**",
      "**/.next/**",
      "**/dist-css/**",
      "apps/e2e/artifacts/**",
    ],
  },
  js.configs.recommended,
  {
    files: ["**/*.ts", "**/*.tsx"],
    extends: [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ["**/*.js", "**/*.mjs"],
    languageOptions: { globals: { process: "readonly", console: "readonly" } },
  },
  {
    // Layering: packages must never import from apps.
    files: ["packages/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@seo-geo/web", "@seo-geo/web/*", "**/apps/**", "apps/**"],
              message: "Layering violation: packages/* must never import from apps/*.",
            },
          ],
          paths: [EMBEDDED_PG_BAN],
        },
      ],
    },
  },
  {
    // embedded-postgres is a development convenience: only packages/db/src/embedded.ts may import it.
    files: ["apps/**/*.ts", "apps/**/*.tsx"],
    rules: { "no-restricted-imports": ["error", { paths: [EMBEDDED_PG_BAN] }] },
  },
  {
    files: ["packages/db/src/embedded.ts"],
    rules: { "no-restricted-imports": "off" },
  },
  prettier,
);
