import { expect, it, vi } from "vitest";
import { checkWithReacher, reacherSettings } from "../src/server/verification/reacher";
import { runVerification } from "../src/server/verification/engine";

const email = "alex@example.org";
const options = { enabled: true, url: "http://127.0.0.1:8080/v0/check_email", key: "private-test-key" };
const response = (smtp: unknown, input = email) => Response.json({ input, is_reachable: "safe", smtp });
it("allows only configured HTTPS or explicit loopback endpoints", () => {
  expect(reacherSettings({})).toEqual({ enabled: false });
  expect(reacherSettings({ VERIFICATION_REACHER_ENABLED: "true", REACHER_URL: "http://127.0.0.1:8080" }).url).toBe(options.url);
  for (const url of ["http://169.254.169.254", "http://reacher.internal", "https://user:pass@service.org", "https://service.org?target=other", "https://service.org/redirect"])
    expect(() => reacherSettings({ VERIFICATION_REACHER_ENABLED: "true", REACHER_URL: url })).toThrow();
});
it("keeps upstream acceptance, catch-all and inconclusive reports distinct without leaking keys", async () => {
  const smtp = { can_connect_smtp: true, is_catch_all: false, is_deliverable: true, is_disabled: false };
  const request = vi.fn<typeof fetch>().mockImplementation(async () => response(smtp));
  const report = await checkWithReacher(email, options, AbortSignal.timeout(5000), request);
  expect(report.status).toBe("reported_accepted"); expect(JSON.stringify(report)).not.toContain(options.key);
  expect(request.mock.calls[0][1]).toMatchObject({ redirect: "error", credentials: "omit", body: JSON.stringify({ to_email: email }), headers: { Authorization: options.key } });
  expect((await checkWithReacher(email, options, AbortSignal.timeout(5000), async () => response({ ...smtp, is_catch_all: true }))).status).toBe("accept_all");
  expect((await checkWithReacher(email, options, AbortSignal.timeout(5000), async () => response({ ...smtp, can_connect_smtp: false }))).status).toBe("unknown");
  expect((await checkWithReacher(email, options, AbortSignal.timeout(5000), async () => response(smtp, "other@example.org"))).status).toBe("unknown");
});
it("bounds failure responses and never retries or sends proxy instructions", async () => {
  for (const status of [401, 429, 503]) {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response("error", { status }));
    expect((await checkWithReacher(email, options, AbortSignal.timeout(5000), request)).status).toBe("unknown");
    expect(request).toHaveBeenCalledTimes(1);
  }
  expect((await checkWithReacher(email, options, AbortSignal.timeout(5000), async () => new Response("x".repeat(64001)))).status).toBe("unknown");
});

it("requires mailbox opt-in and does not promote backend acceptance to verified", async () => {
  const request = vi.fn<typeof fetch>().mockImplementation(async () => response({ can_connect_smtp: true, is_catch_all: false, is_deliverable: true, is_disabled: false }));
  const dependencies = { reacherFetch: request, dns: { mx: async () => [{ exchange: "mx.example.org", priority: 10 }], addresses: async () => [{ address: "8.8.8.8", family: 4 }] } };
  const settings = { smtpEnabled: false, helo: "", from: "", requireTLS: true, reacher: options };
  expect((await runVerification(email, false, settings, AbortSignal.timeout(5000), dependencies)).verificationStatus).toBe("not_checked");
  expect(request).not.toHaveBeenCalled();
  const accepted = await runVerification(email, true, settings, AbortSignal.timeout(5000), dependencies);
  expect(accepted).toMatchObject({ verificationStatus: "unknown", reacher: { status: "reported_accepted" }, checks: { mailbox: { status: "unknown" } } });
  const noRoute = await runVerification(email, true, settings, AbortSignal.timeout(5000), { ...dependencies, dns: { ...dependencies.dns, mx: async () => [{ exchange: ".", priority: 0 }] } });
  expect(noRoute.verificationStatus).toBe("invalid"); expect(request).toHaveBeenCalledTimes(1);
});
