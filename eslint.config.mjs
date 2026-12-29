import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-e2e/**",
    ".next-auth-e2e/**",
    ".next-discovery-e2e/**",
    ".next-verification-e2e/**",
    ".next-domain-search-e2e/**",
    ".domain-search-test-results/**",
    ".domain-search-test-data/**",
    ".verification-test-results/**",
    ".verification-test-data/**",
    ".auth-test-results/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
