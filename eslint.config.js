// ESLint flat config. `.astro` files are type-checked by `astro check`; the build-output
// isolation check (scripts/check-isolation.mjs) is the final guard for the public site.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

const DASHBOARD_ONLY = ["react", "react-dom", "react-dom/*", "@radix-ui/*", "@tanstack/*", "msw", "msw/*", "react-hook-form"];

export default tseslint.config(
  { ignores: ["**/dist/**", "**/.astro/**", "**/node_modules/**", "docs/**", "apps/dashboard/public/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    // `_name` marks a deliberately discarded value (e.g. dropping a field with destructuring).
    rules: { "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" }] },
  },
  {
    // Public site: must never pull in dashboard code or dashboard-only libraries.
    files: ["apps/site/**/*.{ts,js,mjs}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["**/dashboard/**", "@viora/dashboard", "@viora/dashboard/*"], message: "The public site must never import dashboard code." },
            { group: DASHBOARD_ONLY, message: "Dashboard-only library — the public site ships no framework runtime." },
          ],
        },
      ],
    },
  },
  {
    // Dashboard: never import the public site; shared code lives in packages/*.
    files: ["apps/dashboard/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "no-restricted-imports": ["error", { patterns: [{ group: ["**/site/**", "@viora/site"], message: "Shared code belongs in packages/*." }] }],
    },
  },
  {
    // Shared packages never depend on apps.
    files: ["packages/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ group: ["**/apps/**", "@viora/site", "@viora/dashboard"], message: "packages/* must not depend on apps/*." }] }],
    },
  },
);
