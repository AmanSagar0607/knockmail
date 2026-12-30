import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e", testMatch: "**/discovery.spec.ts", fullyParallel: false, workers: 1,
  use: { baseURL: "http://localhost:3102", trace: "retain-on-failure" },
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: "http://localhost:3102/email-finder", reuseExistingServer: false, timeout: 120_000,
    env: { NODE_ENV: "development", NODE_TLS_REJECT_UNAUTHORIZED: "1", KNOCKMAIL_DISCOVERY_E2E: "true",
      APP_ORIGIN: "http://localhost:3102", BETTER_AUTH_URL: "http://localhost:3102", PORT: "3102", APP_RELEASE_MODE: "public_beta", FEATURE_EMAIL_FINDER: "true",
      HASDATA_API_KEY: "e2e-placeholder", TINYFISH_API_KEY: "e2e-placeholder", FEATURE_COMPANY_SEARCH: "true", DISCOVERY_BLOCKED_DOMAINS: "", WAITLIST_DB_PATH: "./test-results/discovery.sqlite", TRUSTED_CLIENT_IP_HEADER: "",
      DISCOVERY_PERSISTENCE_ENABLED: "true", DISCOVERY_JOBS_ENABLED: "true", DISCOVERY_RETENTION_HOURS: "24" },
  },
});
