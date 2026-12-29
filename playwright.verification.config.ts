import { defineConfig } from "@playwright/test";

const smtpUi = process.env.KNOCKMAIL_SMTP_UI_TEST === "true";
export default defineConfig({
  outputDir: ".verification-test-results",
  testDir: "./tests/e2e", testMatch: smtpUi ? "**/verification-smtp.spec.ts" : "**/verification.spec.ts", workers: 1,
  use: { baseURL: "http://localhost:3106", trace: "retain-on-failure" },
  webServer: {
    command: "node scripts/e2e-server.mjs", url: "http://localhost:3106/login", reuseExistingServer: false, timeout: 120_000,
    env: {
      NODE_ENV: "development", NODE_TLS_REJECT_UNAUTHORIZED: "1", KNOCKMAIL_VERIFICATION_E2E: "true",
      APP_ORIGIN: "http://localhost:3106", BETTER_AUTH_URL: "http://localhost:3106", PORT: "3106",
      APP_RELEASE_MODE: "public_beta", FEATURE_EMAIL_FINDER: "true", FEATURE_EMAIL_VERIFIER: "true",
      VERIFICATION_SMTP_ENABLED: smtpUi ? "true" : "false",
      VERIFICATION_SMTP_HELO: smtpUi ? "probe.example.net" : "", VERIFICATION_SMTP_FROM: smtpUi ? "postmaster@example.net" : "",
      VERIFICATION_SMTP_REQUIRE_TLS: "true", DISCOVERY_BLOCKED_DOMAINS: "", TRUSTED_CLIENT_IP_HEADER: "",
      WAITLIST_DB_PATH: "./.verification-test-data/checks.sqlite",
    },
  },
});
