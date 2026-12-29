import { defineConfig } from "@playwright/test";

export default defineConfig({
  outputDir: ".domain-search-test-results",
  testDir: "./tests/e2e", testMatch: "**/domain-search.spec.ts", workers: 1,
  use: { baseURL: "http://localhost:3108", trace: "retain-on-failure" },
  webServer: {
    command: "node scripts/e2e-server.mjs", url: "http://localhost:3108/login", reuseExistingServer: false, timeout: 120_000,
    env: {
      NODE_ENV: "development", NODE_TLS_REJECT_UNAUTHORIZED: "1", KNOCKMAIL_DOMAIN_SEARCH_E2E: "true",
      APP_ORIGIN: "http://localhost:3108", BETTER_AUTH_URL: "http://localhost:3108", PORT: "3108",
      APP_RELEASE_MODE: "public_beta", FEATURE_DOMAIN_SEARCH: "true", FEATURE_EMAIL_FINDER: "true", FEATURE_EMAIL_VERIFIER: "true",
      VERIFICATION_SMTP_ENABLED: "false", DISCOVERY_BLOCKED_DOMAINS: "", TRUSTED_CLIENT_IP_HEADER: "",
      WAITLIST_DB_PATH: "./.domain-search-test-data/checks.sqlite",
    },
  },
});
