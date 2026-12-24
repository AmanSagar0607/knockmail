import { describe, expect, it } from "vitest";
import { featureAvailable, featureNames, parseConfig } from "../src/server/config-schema";

describe("release configuration", () => {
  it("defaults to waitlist and never promotes missing implementations", () => {
    const config = parseConfig({});
    expect(config.mode).toBe("waitlist");
    expect(featureAvailable(config, "WAITLIST")).toBe(true);
    for (const name of featureNames.filter(name => name !== "WAITLIST")) {
      expect(featureAvailable(parseConfig({ APP_RELEASE_MODE: "public", [`FEATURE_${name}`]: "true", FEATURE_AUTH: "true" }), name)).toBe(false);
    }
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
