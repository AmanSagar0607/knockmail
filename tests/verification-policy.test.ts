import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { parseConfig } from "../src/server/config-schema";
import { verifyProfessionalEmail } from "../src/server/verification/service";
import { WaitlistStore } from "../src/server/waitlist/store";
import { POST, GET } from "../src/app/api/email-verifier/route";

const session = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: session } } }));
let directory: string, database: string;
const config = (extra: Record<string, string> = {}) => parseConfig({
  APP_RELEASE_MODE: "public_beta", FEATURE_EMAIL_VERIFIER: "true", WAITLIST_DB_PATH: database, ...extra,
});
const context = () => ({ config: config(), userId: "verification-user" });
const request = (body: unknown, origin = "http://localhost:3000") => new Request("http://localhost:3000/api/email-verifier", {
  method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify(body),
});
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "knockmail-verification-"));
  database = join(directory, "test.sqlite");
  for (const [key, value] of Object.entries({
    WAITLIST_DB_PATH: database, NODE_ENV: "test", APP_RELEASE_MODE: "public_beta", FEATURE_EMAIL_VERIFIER: "true",
    APP_ORIGIN: "http://localhost:3000", TRUSTED_CLIENT_IP_HEADER: "", DISCOVERY_BLOCKED_DOMAINS: "",
    VERIFICATION_SMTP_ENABLED: "false", VERIFICATION_SMTP_REQUIRE_TLS: "true",
  })) vi.stubEnv(key, value);
  session.mockResolvedValue({ user: { id: "verification-user" } });
});
afterEach(() => {
  vi.unstubAllEnvs(); vi.restoreAllMocks();
  const target = resolve(directory);
  if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("knockmail-verification-")) throw new Error("Unsafe test cleanup path");
  rmSync(target, { force: true, recursive: true });
});

it("enforces release, identity and suppression in the shared service before network work", async () => {
  const mx = vi.fn();
  await expect(verifyProfessionalEmail({ email: "alex@example.org" }, { config: config({ APP_RELEASE_MODE: "waitlist" }), userId: "user" }, { dns: { mx } })).rejects.toMatchObject({ status: 404 });
  await expect(verifyProfessionalEmail({ email: "alex@example.org" }, { config: config() }, { dns: { mx } })).rejects.toMatchObject({ status: 401 });
  await expect(verifyProfessionalEmail({ email: "alex@example.org" }, { config: config({ DISCOVERY_BLOCKED_DOMAINS: "example.org" }), userId: "user" }, { dns: { mx } })).rejects.toMatchObject({ status: 403 });
  expect(mx).not.toHaveBeenCalled();
});
it("rejects cancellation and extra fields without touching DNS", async () => {
  const mx = vi.fn();
  await expect(verifyProfessionalEmail({ email: "alex@example.org" }, { ...context(), signal: AbortSignal.abort() }, { dns: { mx } })).rejects.toMatchObject({ status: 408 });
  await expect(verifyProfessionalEmail({ email: "alex@example.org", smtpHost: "127.0.0.1" }, context(), { dns: { mx } })).rejects.toMatchObject({ status: 400 });
  expect(mx).not.toHaveBeenCalled();
});
it("bounds concurrent checks in the shared service and releases slots on completion", async () => {
  let finish: () => void = () => {};
  const wait = new Promise<{ exchange: string; priority: number }[]>(resolve => { finish = () => resolve([{ exchange: ".", priority: 0 }]); });
  const dependencies = { dns: { mx: async () => wait } };
  const first = verifyProfessionalEmail({ email: "alex@example.org" }, context(), dependencies);
  const second = verifyProfessionalEmail({ email: "sam@example.org" }, context(), dependencies);
  await expect(verifyProfessionalEmail({ email: "pat@example.org" }, context(), dependencies)).rejects.toMatchObject({ status: 503 });
  finish();
  await Promise.all([first, second]);
  expect((await verifyProfessionalEmail({ email: "invalid-format" }, context())).verificationStatus).toBe("invalid");
});
it("shares verification and mailbox-probe quotas across SQLite connections and expires them", () => {
  const first = new WaitlistStore(database), second = new WaitlistStore(database);
  try {
    first.consumeVerificationQuota("Alex@example.org", "example.org", "user-1", undefined, true, 1000);
    second.consumeVerificationQuota("alex@example.org", "example.org", "user-2", undefined, true, 61_001);
    expect(() => first.consumeVerificationQuota("ALEX@example.org", "example.org", "user-3", undefined, true, 121_002)).toThrow();
    expect(() => second.consumeVerificationQuota("sam@example.org", "example.org", "user-1", undefined, true, 121_002)).not.toThrow();
    expect(() => first.consumeVerificationQuota("alex@example.org", "example.org", "user-1", undefined, true, 86_401_001)).not.toThrow();
  } finally { first.close(); second.close(); }
});
it("persists only keyed quota counters, without the submitted address or check results", async () => {
  await verifyProfessionalEmail({ email: "unique-not-an-address" }, context());
  const db = new DatabaseSync(database);
  try {
    expect(db.prepare("SELECT * FROM waitlist").all()).toEqual([]);
    const counters = JSON.stringify(db.prepare("SELECT * FROM rate_limits").all());
    expect(counters).not.toContain("unique-not-an-address");
    expect(counters).not.toContain("verification-user");
  } finally { db.close(); }
});
it("enforces origin, session, input, trusted-proxy and disabled-route boundaries", async () => {
  expect((await POST(request({ email: "invalid-format" }, "https://other.example"))).status).toBe(403);
  session.mockResolvedValueOnce(null);
  expect((await POST(request({ email: "invalid-format" }))).status).toBe(401);
  const response = await POST(request({ email: "invalid-format" }));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toMatchObject({ verificationStatus: "invalid", checks: { syntax: { status: "invalid" }, mailbox: { status: "not_checked" } } });
  expect((await POST(request({ email: "a@example.org", port: 25 }))).status).toBe(400);
  expect((await POST(request({ email: "a@example.org\nDATA" }))).status).toBe(400);
  expect((await GET()).status).toBe(405);
  vi.stubEnv("TRUSTED_CLIENT_IP_HEADER", "x-real-ip");
  expect((await POST(request({ email: "invalid-format" }))).status).toBe(400);
  vi.stubEnv("APP_RELEASE_MODE", "maintenance");
  expect((await POST(request({ email: "invalid-format" }))).status).toBe(404);
  expect((await GET()).status).toBe(404);
});
it("honors persisted emergency release settings", async () => {
  const store = new WaitlistStore(database);
  try { store.setReleaseMode("maintenance", 0); } finally { store.close(); }
  expect((await POST(request({ email: "invalid-format" }))).status).toBe(404);
});
