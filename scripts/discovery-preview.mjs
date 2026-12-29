// Isolated local preview. It uses its own database and does not change the waitlist instance.
Object.assign(process.env, {
  NODE_ENV: "development",
  KNOCKMAIL_DISCOVERY_E2E: "true",
  KNOCKMAIL_COMPILED_TESTS: "true",
  APP_ORIGIN: "http://localhost:3102",
  BETTER_AUTH_URL: "http://localhost:3102",
  APP_RELEASE_MODE: "public_beta",
  FEATURE_EMAIL_FINDER: "true",
  FEATURE_EMAIL_VERIFIER: "true",
  FEATURE_DOMAIN_SEARCH: "true",
  VERIFICATION_SMTP_ENABLED: "false",
  WAITLIST_DB_PATH: "./data/discovery-preview.sqlite",
  TRUSTED_CLIENT_IP_HEADER: "",
  PORT: "3102",
});
await import("./e2e-server.mjs");
