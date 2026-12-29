import { describe, expect, it, vi } from "vitest";
import { inspectSyntax, verificationSchema } from "../src/server/verification/schema";
import { addressSignals } from "../src/server/verification/signals";
import { inspectMailRouting, type MailDnsDependencies } from "../src/server/verification/dns";
import { runVerification } from "../src/server/verification/engine";
import { parseConfig, featureAvailable } from "../src/server/config-schema";

const options = { smtpEnabled: false, helo: "", from: "", requireTLS: true };
const signal = () => AbortSignal.timeout(5000);
const publicAddress = [{ address: "8.8.8.8", family: 4 }];
const dns: MailDnsDependencies = { mx: async () => [{ exchange: "mx.example.org", priority: 10 }], addresses: async () => publicAddress };
const failure = (code: string) => Object.assign(new Error(), { code });

describe("verification syntax and domain signals", () => {
  it("normalizes only the domain, preserves local-part case and accepts internationalized domains", () => {
    expect(inspectSyntax("Person+work@EXAMPLE.ORG")).toMatchObject({ email: "Person+work@example.org", status: "valid", domain: "example.org" });
    expect(inspectSyntax("person@bücher.de")).toMatchObject({ email: "person@xn--bcher-kva.de", status: "valid" });
    expect(inspectSyntax("person@例子.公司")).toMatchObject({ email: "person@xn--fsqu00a.xn--55qx5d", status: "valid" });
    expect(inspectSyntax("person@www.example.org").domain).toBe("www.example.org");
  });
  it("separates invalid syntax from unsupported valid address forms", () => {
    for (const email of ["plain", "a@@example.org", ".person@example.org", "a..b@example.org", "a@-example.org", "a".repeat(65) + "@example.org"]) expect(inspectSyntax(email).status, email).toBe("invalid");
    for (const email of ["名@example.org", '"given name"@example.org', "person@[192.0.2.1]"]) expect(inspectSyntax(email).status, email).toBe("unsupported");
    expect(verificationSchema.safeParse({ email: "person@example.org\r\nRCPT TO:<x@example.org>" }).success).toBe(false);
    expect(verificationSchema.safeParse({ email: "person@example.org", target: "127.0.0.1" }).success).toBe(false);
  });
  it("uses an offline, attributed disposable snapshot and reports roles as separate signals", () => {
    const result = addressSignals("support+help@mailinator.com", "mailinator.com");
    expect(result.disposable).toMatchObject({ status: "listed", matchedDomain: "mailinator.com" });
    expect(result.disposable.revision).toHaveLength(40);
    expect(result.disposable.sourceUrl).toContain(result.disposable.revision);
    expect(result.role.status).toBe("detected");
    expect(addressSignals("person@sub.mailinator.com", "sub.mailinator.com").disposable.status).toBe("listed");
    expect(addressSignals("person@gmail.com", "gmail.com").disposable.status).toBe("not_listed");
    expect(addressSignals("alex@example.org", "example.org").role.status).toBe("not_detected");
  });
});

describe("mail routing", () => {
  it("returns MX evidence without treating it as a mailbox verification", async () => {
    const result = await runVerification("alex@example.org", false, options, signal(), { dns });
    expect(result.verificationStatus).toBe("not_checked");
    expect(result.checks.dns).toMatchObject({ status: "mx", records: [{ exchange: "mx.example.org", priority: 10 }] });
    expect(result.checks.mailbox.status).toBe("not_checked");
  });
  it("honors null MX and rejects conflicting null-MX records as inconclusive", async () => {
    const noMail = { ...dns, mx: async () => [{ exchange: ".", priority: 0 }] };
    expect((await runVerification("alex@example.org", false, options, signal(), { dns: noMail })).verificationStatus).toBe("invalid");
    const conflict = await inspectMailRouting("example.org", signal(), { ...dns, mx: async () => [{ exchange: ".", priority: 0 }, { exchange: "mx.example.org", priority: 10 }] });
    expect(conflict.check.status).toBe("invalid_records");
    expect(conflict.destinations).toEqual([]);
  });
  it("uses implicit MX when explicit MX is absent and public addresses exist", async () => {
    for (const mx of [async () => [], async () => { throw failure("ENODATA"); }]) {
      const result = await inspectMailRouting("example.org", signal(), { ...dns, mx });
      expect(result.check.status).toBe("implicit_mx");
      expect(result.destinations[0].hostname).toBe("example.org");
    }
  });
  it("separates nonexistent/no-mail domains from temporary DNS failures", async () => {
    const absent = await runVerification("alex@example.org", false, options, signal(), { dns: { ...dns, mx: async () => { throw failure("ENOTFOUND"); } } });
    expect(absent.verificationStatus).toBe("invalid");
    const transient = await runVerification("alex@example.org", false, options, signal(), { dns: { ...dns, mx: async () => { throw failure("ESERVFAIL"); } } });
    expect(transient.verificationStatus).toBe("unknown");
    expect(transient.checks.dns.status).toBe("temporary_failure");
    const noAddress = await inspectMailRouting("example.org", signal(), { mx: async () => [], addresses: async () => { throw failure("ENODATA"); } });
    expect(noAddress.check.status).toBe("no_address");
  });
  it("rejects mixed/private answers, address literals and unsupported MX hosts", async () => {
    const mixed = await inspectMailRouting("example.org", signal(), { ...dns, addresses: async () => [...publicAddress, { address: "127.0.0.1", family: 4 }] });
    expect(mixed.check.status).toBe("blocked");
    expect(mixed.destinations).toEqual([]);
    const local = await inspectMailRouting("example.org", signal(), { ...dns, mx: async () => [{ exchange: "127.0.0.1", priority: 0 }] });
    expect(local.check.status).toBe("invalid_records");
    expect((await inspectMailRouting("localhost", signal(), dns)).check.status).toBe("blocked");
  });
  it("limits DNS destinations and handles cancellation without an invalid verdict", async () => {
    const resolve = vi.fn(async () => publicAddress);
    await inspectMailRouting("example.org", signal(), { mx: async () => Array.from({ length: 20 }, (_, i) => ({ exchange: `mx${i}.example.org`, priority: i })), addresses: resolve });
    expect(resolve).toHaveBeenCalledTimes(3);
    const result = await runVerification("alex@example.org", false, options, AbortSignal.abort(), { dns });
    expect(result.verificationStatus).toBe("unknown");
  });
  it("returns invalid syntax without calling DNS and never probes when disabled", async () => {
    const mx = vi.fn();
    const connect = vi.fn();
    const invalid = await runVerification("not-an-address", true, options, signal(), { dns: { mx }, smtp: { connect } });
    expect(invalid.verificationStatus).toBe("invalid");
    expect(mx).not.toHaveBeenCalled();
    const valid = await runVerification("alex@example.org", true, options, signal(), { dns, smtp: { connect } });
    expect(valid.verificationStatus).toBe("not_checked");
    expect(connect).not.toHaveBeenCalled();
  });
});

describe("verifier release and SMTP configuration", () => {
  it("gates the verifier independently and requires production origin/privacy settings", () => {
    for (const mode of ["waitlist", "private_beta", "maintenance"]) expect(featureAvailable(parseConfig({ APP_RELEASE_MODE: mode, FEATURE_AUTH: "true", FEATURE_EMAIL_VERIFIER: "true" }), "EMAIL_VERIFIER")).toBe(false);
    for (const mode of ["public", "public_beta"]) expect(featureAvailable(parseConfig({ APP_RELEASE_MODE: mode, FEATURE_EMAIL_VERIFIER: "true" }), "EMAIL_VERIFIER")).toBe(true);
    expect(featureAvailable(parseConfig({ APP_RELEASE_MODE: "public" }), "EMAIL_VERIFIER")).toBe(false);
    expect(featureAvailable(parseConfig({ APP_RELEASE_MODE: "public", NODE_ENV: "production", FEATURE_EMAIL_VERIFIER: "true" }), "EMAIL_VERIFIER")).toBe(false);
  });
  it("keeps SMTP off by default and validates operator settings", () => {
    expect(parseConfig({}).verification.smtpEnabled).toBe(false);
    for (const env of [{ VERIFICATION_SMTP_ENABLED: "yes" }, { VERIFICATION_SMTP_ENABLED: "true" }, { VERIFICATION_SMTP_ENABLED: "true", VERIFICATION_SMTP_HELO: "127.0.0.1", VERIFICATION_SMTP_FROM: "probe@example.org" }]) expect(() => parseConfig(env)).toThrow();
    expect(parseConfig({ VERIFICATION_SMTP_ENABLED: "true", VERIFICATION_SMTP_HELO: "mail.example.org", VERIFICATION_SMTP_FROM: "probe@example.org" }).verification).toMatchObject({ smtpEnabled: true, requireTLS: true });
  });
});
