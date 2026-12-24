import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { POST } from "../src/app/api/waitlist/route";
import { DELETE, GET } from "../src/app/api/admin/waitlist/route";
import { RateLimitError, WaitlistStore, csvCell } from "../src/server/waitlist/store";
import { signupSchema } from "../src/server/waitlist/schema";
import { HttpError, readJson } from "../src/server/http";

const token = "test-admin-token-32-characters-long-not-real";
let directory: string;
let database: string;
function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/waitlist", { method: "POST", headers: { origin: "http://localhost:3000", "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
}
function signup(email = "person@example.com") { return { email, consent: true, referralSource: "", website: "" }; }
function admin(method = "GET", body?: unknown, bearer = token) {
  return new Request("http://localhost:3000/api/admin/waitlist", { method, headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
}
function rows() { const store = new WaitlistStore(database); try { return store.exportRows(); } finally { store.close(); } }

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "knockmail-test-"));
  database = join(directory, "waitlist.sqlite");
  vi.stubEnv("WAITLIST_DB_PATH", database);
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("APP_RELEASE_MODE", "waitlist");
  vi.stubEnv("FEATURE_WAITLIST", "true");
  vi.stubEnv("APP_ORIGIN", "http://localhost:3000");
  vi.stubEnv("ADMIN_EXPORT_TOKEN", token);
  vi.stubEnv("TRUSTED_CLIENT_IP_HEADER", "");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers();
  const target = resolve(directory);
  if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("knockmail-test-")) throw new Error("Unsafe test cleanup path");
  rmSync(target, { recursive: true, force: true });
});

describe("persistent signup and abuse limits", () => {
  it("normalizes addresses, persists across reopen, and deduplicates concurrent requests", async () => {
    const responses = await Promise.all([POST(request(signup(" PERSON@example.com "))), POST(request(signup()))]);
    expect(responses.map(r => r.status)).toEqual([202, 202]);
    expect(await responses[0].text()).toBe(await responses[1].text());
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ email: "person@example.com", privacy_version: "2026-12-24" });
  });
  it("shares quotas across separate database connections and expires them", () => {
    const first = new WaitlistStore(database), second = new WaitlistStore(database);
    try {
      first.consumeQuota("a@example.com", "127.0.0.1", 1000);
      second.consumeQuota("a@example.com", "127.0.0.1", 1000);
      first.consumeQuota("a@example.com", "127.0.0.1", 1000);
      expect(() => second.consumeQuota("a@example.com", undefined, 1000)).toThrow(RateLimitError);
      expect(() => second.consumeQuota("a@example.com", undefined, 86_401_001)).not.toThrow();
    } finally { first.close(); second.close(); }
  });
  it("returns a retry header after repeated attempts", async () => {
    for (let i = 0; i < 3; i++) expect((await POST(request(signup()))).status).toBe(202);
    const limited = await POST(request(signup()));
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(rows()).toHaveLength(1);
  });
  it("does not store honeypot submissions", async () => {
    expect((await POST(request({ ...signup(), website: "spam" }))).status).toBe(202);
    expect(rows()).toHaveLength(0);
  });
  it("rejects invalid input, unknown fields and missing consent", async () => {
    for (const body of [signup("bad"), { ...signup(), consent: false }, { ...signup(), admin: true }, { ...signup(), referralSource: "x".repeat(121) }]) {
      expect((await POST(request(body))).status).toBe(400);
    }
  });
  it("validates exact origin, content type and body limits", async () => {
    expect((await POST(request(signup(), { origin: "https://evil.example" }))).status).toBe(403);
    expect((await POST(request(signup(), { "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect((await POST(request(signup(), { "content-type": "text/plain" }))).status).toBe(415);
    expect((await POST(request({ email: "x".repeat(9000) }))).status).toBe(413);
    expect((await POST(new Request("http://localhost:3000/api/waitlist", { method: "POST", headers: { origin: "http://localhost:3000", "content-type": "application/json" }, body: "{" }))).status).toBe(400);
  });
  it("ignores untrusted IP headers and requires configured proxy header", async () => {
    expect((await POST(request(signup(), { "x-real-ip": "junk" }))).status).toBe(202);
    vi.stubEnv("TRUSTED_CLIENT_IP_HEADER", "x-real-ip");
    expect((await POST(request(signup()))).status).toBe(400);
    for (let i = 0; i < 5; i++) expect((await POST(request(signup(`p${i}@example.com`), { "x-real-ip": "203.0.113.10" }))).status).toBe(202);
    expect((await POST(request(signup("other@example.com"), { "x-real-ip": "203.0.113.10" }))).status).toBe(429);
  });
  it("fails safely when storage cannot open", async () => {
    vi.stubEnv("WAITLIST_DB_PATH", directory);
    const response = await POST(request(signup()));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain(directory);
  });
});

describe("backend feature and admin enforcement", () => {
  it.each(["maintenance", "private_beta"])("denies direct signup in %s", async mode => {
    vi.stubEnv("APP_RELEASE_MODE", mode);
    vi.stubEnv("FEATURE_AUTH", "true");
    expect((await POST(request(signup()))).status).toBe(503);
  });
  it("denies direct signup when flag is disabled", async () => {
    vi.stubEnv("FEATURE_WAITLIST", "false");
    expect((await POST(request(signup()))).status).toBe(503);
  });
  it("protects exports and removals, including missing credentials", async () => {
    expect((await GET(admin("GET", undefined, "wrong"))).status).toBe(401);
    expect((await DELETE(admin("DELETE", { email: "person@example.com" }, "wrong"))).status).toBe(401);
    vi.stubEnv("ADMIN_EXPORT_TOKEN", "");
    expect((await GET(admin())).status).toBe(401);
  });
  it("exports safe CSV and permits authenticated deletion", async () => {
    const store = new WaitlistStore(database);
    try { store.signup(signupSchema.parse({ ...signup(), referralSource: '=HYPERLINK("bad")' })); } finally { store.close(); }
    const response = await GET(admin());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toContain("\"'=HYPERLINK");
    expect((await DELETE(admin("DELETE", { email: "PERSON@example.com" }))).status).toBe(200);
    expect(rows()).toHaveLength(0);
  });
  it("denies admin operations during maintenance", async () => {
    vi.stubEnv("APP_RELEASE_MODE", "maintenance");
    expect((await GET(admin())).status).toBe(503);
    expect((await DELETE(admin("DELETE", { email: "person@example.com" }))).status).toBe(503);
  });
  it.each(["=1+1", " +cmd", "-1", "@SUM(A1)", "\tformula", "\rformula"])("escapes spreadsheet value %s", value => {
    expect(csvCell(value).startsWith('"\'')).toBe(true);
  });
});

it("times out a stalled body without blocking indefinitely", async () => {
  vi.useFakeTimers();
  const body = new ReadableStream({ start() {} });
  const req = { headers: new Headers({ "content-type": "application/json" }), body } as Request;
  const result = expect(readJson(req)).rejects.toEqual(new HttpError(408, "Request timed out."));
  await vi.advanceTimersByTimeAsync(5001);
  await result;
});
