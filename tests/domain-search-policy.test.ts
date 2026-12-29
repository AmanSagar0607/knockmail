import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { featureAvailable, parseConfig } from "../src/server/config-schema";
import { searchDomain } from "../src/server/domain-search/service";
import { POST, GET } from "../src/app/api/domain-search/route";
import { WaitlistStore } from "../src/server/waitlist/store";
import type { PublicTransport } from "../src/server/network/public-web";

const session = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: session } } }));
let directory: string, database: string;
const config = (extra: Record<string, string> = {}) => parseConfig({ APP_RELEASE_MODE: "public_beta", FEATURE_DOMAIN_SEARCH: "true", WAITLIST_DB_PATH: database, ...extra });
const context = () => ({ config: config(), userId: "domain-test-user" });
const request = (body: unknown, origin = "http://localhost:3000") => new Request("http://localhost:3000/api/domain-search", {
  method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body),
});
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "knockmail-domain-"));
  database = join(directory, "test.sqlite");
  for (const [key, value] of Object.entries({
    NODE_ENV: "test", WAITLIST_DB_PATH: database, APP_RELEASE_MODE: "public_beta", FEATURE_DOMAIN_SEARCH: "true",
    APP_ORIGIN: "http://localhost:3000", TRUSTED_CLIENT_IP_HEADER: "", DISCOVERY_BLOCKED_DOMAINS: "", VERIFICATION_SMTP_ENABLED: "false",
  })) vi.stubEnv(key, value);
  session.mockResolvedValue({ user: { id: "domain-test-user" } });
});
afterEach(() => {
  vi.unstubAllEnvs(); vi.restoreAllMocks();
  const target = resolve(directory);
  if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("knockmail-domain-")) throw new Error("Unsafe test cleanup path");
  rmSync(target, { recursive: true, force: true });
});

it("enables only the implemented domain tool in eligible modes with its flag and production prerequisites", () => {
  for (const mode of ["waitlist", "maintenance", "private_beta"]) expect(featureAvailable(config({ APP_RELEASE_MODE: mode, FEATURE_AUTH: "true" }), "DOMAIN_SEARCH")).toBe(false);
  for (const mode of ["public", "public_beta"]) expect(featureAvailable(config({ APP_RELEASE_MODE: mode }), "DOMAIN_SEARCH")).toBe(true);
  expect(featureAvailable(config({ FEATURE_DOMAIN_SEARCH: "false" }), "DOMAIN_SEARCH")).toBe(false);
  expect(featureAvailable(config({ NODE_ENV: "production" }), "DOMAIN_SEARCH")).toBe(false);
  expect(featureAvailable(config({ NODE_ENV: "production", APP_ORIGIN: "https://knockmail.example", PRIVACY_CONTACT_EMAIL: "privacy@example.org" }), "DOMAIN_SEARCH")).toBe(true);
});
it("enforces shared-service identity, release gates and domain suppression before network work", async () => {
  const transport = vi.fn();
  await expect(searchDomain({ domain: "example.org" }, { config: config({ APP_RELEASE_MODE: "waitlist" }), userId: "user" }, { transport })).rejects.toMatchObject({ status: 404 });
  await expect(searchDomain({ domain: "example.org" }, { config: config() }, { transport })).rejects.toMatchObject({ status: 401 });
  await expect(searchDomain({ domain: "sub.example.org" }, { config: config({ DISCOVERY_BLOCKED_DOMAINS: "example.org" }), userId: "user" }, { transport })).rejects.toMatchObject({ status: 403 });
  expect(transport).not.toHaveBeenCalled();
});
it("rejects cancellation, IPs and caller-supplied crawl or mailbox options", async () => {
  const transport = vi.fn();
  await expect(searchDomain({ domain: "example.org" }, { ...context(), signal: AbortSignal.abort() }, { transport })).rejects.toMatchObject({ status: 408 });
  for (const body of [{ domain: "127.0.0.1" }, { domain: "example.org", pages: 500 }, { domain: "example.org", mailboxCheck: true }]) {
    await expect(searchDomain(body, context(), { transport })).rejects.toMatchObject({ status: 400 });
  }
  expect(transport).not.toHaveBeenCalled();
});
it("bounds concurrent domain searches and releases slots when searches complete", async () => {
  const controller = new AbortController();
  const transport: PublicTransport = (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("Canceled")), { once: true }));
  const first = searchDomain({ domain: "example.org" }, { ...context(), signal: controller.signal }, { transport });
  const second = searchDomain({ domain: "different.org" }, { ...context(), signal: controller.signal }, { transport });
  await expect(searchDomain({ domain: "third.org" }, context(), { transport })).rejects.toMatchObject({ status: 503 });
  controller.abort();
  expect((await Promise.allSettled([first, second])).every(result => result.status === "rejected")).toBe(true);
});
it("shares domain quotas across connections, protects target privacy and expires counters", () => {
  const first = new WaitlistStore(database), second = new WaitlistStore(database);
  try {
    for (let i = 0; i < 4; i++) (i % 2 ? first : second).consumeDomainSearchQuota("example.org", "user", undefined, 1000);
    expect(() => first.consumeDomainSearchQuota("example.org", "another-user", undefined, 1000)).toThrow();
    expect(() => second.consumeDomainSearchQuota("example.org", "user", undefined, 3_601_001)).not.toThrow();
  } finally { first.close(); second.close(); }
  const db = new DatabaseSync(database);
  try {
    expect(JSON.stringify(db.prepare("SELECT * FROM rate_limits").all())).not.toContain("example.org");
    expect(db.prepare("SELECT * FROM waitlist").all()).toEqual([]);
  } finally { db.close(); }
});
it("enforces same-origin sessions, content type, strict validation and trusted-proxy settings", async () => {
  expect((await POST(request({ domain: "example.org" }, "https://other.example"))).status).toBe(403);
  session.mockResolvedValueOnce(null);
  expect((await POST(request({ domain: "example.org" }))).status).toBe(401);
  const invalid = await POST(request({ domain: "127.0.0.1" }));
  expect(invalid.status).toBe(400);
  expect(invalid.headers.get("cache-control")).toBe("no-store");
  expect(await invalid.json()).toHaveProperty("field", "domain");
  const wrongType = request({ domain: "example.org" }); wrongType.headers.set("content-type", "text/plain");
  expect((await POST(wrongType)).status).toBe(415);
  expect((await GET()).status).toBe(405);
  vi.stubEnv("TRUSTED_CLIENT_IP_HEADER", "x-real-ip");
  expect((await POST(request({ domain: "example.org" }))).status).toBe(400);
});
it("honors persisted emergency settings and keeps disabled adapters closed", async () => {
  const store = new WaitlistStore(database);
  try { store.setReleaseMode("maintenance", 0); } finally { store.close(); }
  expect((await POST(request({ domain: "example.org" }))).status).toBe(404);
  expect((await GET()).status).toBe(404);
});
