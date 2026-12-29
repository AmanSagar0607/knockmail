import { defineConfig } from "@playwright/test";
export default defineConfig({
  outputDir: ".auth-test-results",
  testDir: "./tests/e2e", testMatch: "auth.spec.ts", workers: 1,
  use: { baseURL: "http://localhost:3104", trace: "retain-on-failure" },
  webServer: {
    command: "node scripts/auth-e2e-server.mjs", url: "http://localhost:3104/login", reuseExistingServer: false, timeout: 120_000,
    env: { NODE_ENV: "development", PORT: "3104", FEATURE_EMAIL_VERIFIER: "false", FEATURE_DOMAIN_SEARCH: "false", VERIFICATION_SMTP_ENABLED: "false", KNOCKMAIL_AUTH_E2E: "true", APP_ORIGIN: "http://localhost:3104", BETTER_AUTH_URL: "http://localhost:3104", APP_RELEASE_MODE: "public_beta", FEATURE_EMAIL_FINDER: "true", WAITLIST_DB_PATH: "./.auth-test-results/database-" + Date.now() + ".sqlite" },
  },
});
