import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e", fullyParallel: false, workers: 1,
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  webServer: {
    command: "node node_modules/next/dist/bin/next dev --port 3100",
    url: "http://localhost:3100", reuseExistingServer: false, timeout: 120_000,
    env: { NODE_ENV: "development", NODE_TLS_REJECT_UNAUTHORIZED: "1", KNOCKMAIL_E2E: "true", APP_ORIGIN: "http://localhost:3100", APP_RELEASE_MODE: "waitlist", FEATURE_WAITLIST: "true", WAITLIST_DB_PATH: "./test-results/e2e.sqlite", ADMIN_EXPORT_TOKEN: "playwright-admin-32-characters-not-real", TRUSTED_CLIENT_IP_HEADER: "" },
  },
});
