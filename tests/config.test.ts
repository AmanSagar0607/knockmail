import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { featureAvailable, featureNames, parseConfig } from "../src/server/config-schema";

describe("release configuration", () => {
  it("ships a usable core MVP example with empty credentials and optional SMTP off", () => {
    const env = parseEnv(readFileSync(".env.example", "utf8"));
    const config = parseConfig(env);
    for (const name of ["EMAIL_FINDER", "EMAIL_VERIFIER", "DOMAIN_SEARCH"] as const) {
      expect(featureAvailable(config, name)).toBe(true);
    }
    expect(env.VERIFICATION_SMTP_ENABLED).toBe("false");
    for (const key of ["ADMIN_EXPORT_TOKEN", "BETTER_AUTH_SECRET", "GITHUB_CLIENT_SECRET", "GOOGLE_CLIENT_SECRET"]) {
      expect(env[key]).toBe("");
    }
    for (const name of featureNames.filter(name => !["WAITLIST", "EMAIL_FINDER", "EMAIL_VERIFIER", "DOMAIN_SEARCH"].includes(name))) {
      expect(env[`FEATURE_${name}`]).toBe("false");
    }
  });
  it("defaults to waitlist and never promotes missing implementations", () => {
    const config = parseConfig({});
    expect(config.mode).toBe("waitlist");
    expect(featureAvailable(config, "WAITLIST")).toBe(true);
    for (const name of featureNames.filter(name => name !== "WAITLIST" && name !== "EMAIL_FINDER" && name !== "EMAIL_VERIFIER" && name !== "DOMAIN_SEARCH" && name !== "PEOPLE_SEARCH")) {
      expect(featureAvailable(parseConfig({ APP_RELEASE_MODE: "public", [`FEATURE_${name}`]: "true", FEATURE_AUTH: "true" }), name)).toBe(false);
    }
  });
  it("only enables the finder in eligible modes with its flag and production requirements", () => {
    for (const mode of ["waitlist", "private_beta", "maintenance"]) {
      expect(featureAvailable(parseConfig({ APP_RELEASE_MODE: mode, FEATURE_AUTH: "true", FEATURE_EMAIL_FINDER: "true" }), "EMAIL_FINDER")).toBe(false);
    }
    for (const mode of ["public", "public_beta"]) {
      expect(featureAvailable(parseConfig({ APP_RELEASE_MODE: mode, FEATURE_EMAIL_FINDER: "true" }), "EMAIL_FINDER")).toBe(true);
      expect(featureAvailable(parseConfig({ APP_RELEASE_MODE: mode }), "EMAIL_FINDER")).toBe(false);
    }
    expect(featureAvailable(parseConfig({ NODE_ENV: "production", APP_RELEASE_MODE: "public", FEATURE_EMAIL_FINDER: "true" }), "EMAIL_FINDER")).toBe(false);
    expect(featureAvailable(parseConfig({ NODE_ENV: "production", APP_RELEASE_MODE: "public", FEATURE_EMAIL_FINDER: "true", APP_ORIGIN: "https://knockmail.example", PRIVACY_CONTACT_EMAIL: "privacy@example.com" }), "EMAIL_FINDER")).toBe(true);
  });
  it.each(["waitlist"])("allows enabled waitlist in %s", mode => {
    expect(featureAvailable(parseConfig({ APP_RELEASE_MODE: mode }), "WAITLIST")).toBe(true);
  });
  it.each(["maintenance", "private_beta", "public_beta", "public"])("denies waitlist in %s", mode => {
    expect(featureAvailable(parseConfig({ APP_RELEASE_MODE: mode, FEATURE_AUTH: "true" }), "WAITLIST")).toBe(false);
  });
  it("fails closed on flags, mode, auth dependencies and malformed deployment values", () => {
    for (const env of [
      { FEATURE_WAITLIST: "FALSE" }, { APP_RELEASE_MODE: "launch" },
      { APP_RELEASE_MODE: "private_beta" }, { FEATURE_WORKSPACE: "true" },
      { APP_ORIGIN: "https://example.com/path" }, { APP_ORIGIN: "https://user:pass@example.com" },
      { ADMIN_EXPORT_TOKEN: "short" }, { TRUSTED_CLIENT_IP_HEADER: "x-forwarded-for" },
      { GITHUB_URL: "https://github.com.evil.test/org/repo" }, { PRIVACY_CONTACT_EMAIL: "invalid" },
    ]) expect(() => parseConfig(env)).toThrow();
    expect(featureAvailable(parseConfig({ FEATURE_WAITLIST: "false" }), "WAITLIST")).toBe(false);
  });
  it("requires HTTPS and a privacy contact to collect production signups", () => {
    expect(featureAvailable(parseConfig({ NODE_ENV: "production" }), "WAITLIST")).toBe(false);
    expect(featureAvailable(parseConfig({ NODE_ENV: "production", APP_ORIGIN: "https://knockmail.example", PRIVACY_CONTACT_EMAIL: "privacy@example.com" }), "WAITLIST")).toBe(true);
  });
});
