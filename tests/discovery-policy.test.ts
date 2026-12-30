import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseConfig } from "../src/server/config-schema";
import { findCompanies, findProfessionalEmail } from "../src/server/discovery/service";
import { POST, GET } from "../src/app/api/email-finder/route";
import { WaitlistStore } from "../src/server/waitlist/store";
import type { PublicTransport } from "../src/server/network/public-web";
import { searchTinyFish } from "../src/server/discovery/tinyfish";

const sessionMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: sessionMock } } }));

let directory: string, database: string;
beforeEach(() => {
  sessionMock.mockResolvedValue({ user: { id: "test-user" } });
  directory = mkdtempSync(join(tmpdir(), "knockmail-discovery-"));
  database = join(directory, "test.sqlite");
  vi.stubEnv("WAITLIST_DB_PATH", database);
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("APP_RELEASE_MODE", "public_beta");
  vi.stubEnv("FEATURE_EMAIL_FINDER", "true");
  vi.stubEnv("APP_ORIGIN", "http://localhost:3000");
  vi.stubEnv("TRUSTED_CLIENT_IP_HEADER", "");
  vi.stubEnv("DISCOVERY_BLOCKED_DOMAINS", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  const target = resolve(directory);
  if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("knockmail-discovery-")) throw new Error("Unsafe test cleanup path");
  rmSync(target, { recursive: true, force: true });
});
const config = (extra: Record<string, string> = {}) => parseConfig({
  APP_RELEASE_MODE: "public_beta", FEATURE_EMAIL_FINDER: "true", WAITLIST_DB_PATH: database, ...extra,
});
const query = { fullName: "Alex Morgan", companyName: "Example Co" };
const request = (body: unknown, origin = "http://localhost:3000") => new Request("http://localhost:3000/api/email-finder", {
  method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify(body),
});

it("only sends opted-in searches to HasData and separates snippets from live pages", async () => {
  vi.stubEnv("HASDATA_API_KEY", "server-test-key");
  const hit = { link: "https://example.org/team", snippet: "Alex Morgan — alex.morgan@example.org." };
  const hasDataFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ organicResults: [
    hit, hit, { ...hit, link: "https://example.org.evil.net/" }, { ...hit, snippet: "alex.morgan@example.org" },
    { ...hit, snippet: "Alex Morgan … amorgan@example.org" }, { ...hit, snippet: "Alex Morgan: other@example.org" },
    { ...hit, snippet: "Alex Morgan: amorgan@example.net" }, { ...hit, snippet: "Alex Morgan: amorgan@example.org, hi@example.org" },
  ] }));
  const transport: PublicTransport = async () => { throw new Error("offline"); };
  const dependencies = { transport, hasDataFetch, mx: async () => "present" as const };
  const context = { config: config(), userId: "tester" };
  const input = { fullName: "Alex Morgan", domain: "example.org" };
  await expect(findProfessionalEmail(input, context, dependencies)).rejects.toMatchObject({ status: 503 });
  await findProfessionalEmail({ ...query, hasData: true }, context, dependencies);
  expect(hasDataFetch).not.toHaveBeenCalled();
  const result = await findProfessionalEmail({ ...input, hasData: true }, context, dependencies);
  expect(result.hasData).toMatchObject({ matched: 1 });
  expect(result.results).toMatchObject([{ email: "alex.morgan@example.org", discoveryMethod: "search_snippet",
    verificationStatus: "not_checked", evidence: [{ url: hit.link, snippet: true }] }]);
  expect(result.sourcesChecked).toEqual([]);
  expect(JSON.stringify(result)).not.toContain("server-test-key");
  expect(hasDataFetch).toHaveBeenCalledTimes(1);
  const [url, options] = hasDataFetch.mock.calls[0];
  expect(String(url)).toMatch(/^https:\/\/api\.hasdata\.com\/scrape\/google-light\/serp\?q=/);
  expect(String(url)).not.toContain("server-test-key");
  expect(options).toMatchObject({ redirect: "error", cache: "no-store", headers: { "x-api-key": "server-test-key" } });
});

it("shares the HasData budget across connections and resets after 24 hours", () => {
  const first = new WaitlistStore(database);
  const second = new WaitlistStore(database);
  try {
    for (let i = 0; i < 6; i++) expect(first.reserveHasData(1000)).toBe(true);
    expect(second.reserveHasData(1001)).toBe(false);
    expect(second.reserveHasData(1000 + 86400000)).toBe(true);
  } finally { first.close(); second.close(); }
});

it("requires explicit TinyFish consent and preserves independent provider evidence", async () => {
  vi.stubEnv("TINYFISH_API_KEY", "tinyfish-server-test-key");
  const hit = { url: "https://example.org/team", snippet: "Alex Morgan: alex.morgan@example.org" };
  const tinyFishFetch = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ results: [
    hit, hit, { ...hit, url: "https://127.0.0.1/team" },
    { ...hit, url: "https://www.linkedin.com/in/alex-morgan" },
    { ...hit, url: "http://example.org/team" },
    { ...hit, snippet: "Alex Morgan mentions Lisa. lisa@example.org" },
    { ...hit, snippet: "Alex Morgan ... alex.morgan@example.org" },
    { ...hit, snippet: "Alex Morgan: alex.morgan@example.org and other@example.org" },
  ] }));
  const transport: PublicTransport = async () => { throw new Error("offline"); };
  const dependencies = { transport, tinyFishFetch, mx: async () => "present" as const };
  const context = { config: config(), userId: "tester" };
  const input = { fullName: "Alex Morgan", domain: "example.org" };
  await expect(findProfessionalEmail(input, context, dependencies)).rejects.toMatchObject({ status: 503 });
  await findProfessionalEmail({ ...query, tinyFish: true }, context, dependencies);
  expect(tinyFishFetch).not.toHaveBeenCalled();
  const result = await findProfessionalEmail({ ...input, tinyFish: true, hasData: false }, context, dependencies);
  expect(result.tinyFish).toMatchObject({ checked: 8, matched: 2 });
  expect(result.hasData).toBeUndefined();
  expect(result.results).toMatchObject([{ email: "alex.morgan@example.org", discoveryMethod: "search_snippet",
    verificationStatus: "not_checked", evidence: [{ url: hit.url, snippet: true, provider: "tinyfish" },
      { url: "https://www.linkedin.com/in/alex-morgan", snippet: true, provider: "tinyfish", thirdParty: true }] }]);
  expect(result.limitations.some(text => text.includes("Third-party pages"))).toBe(true);
  expect(result.sourcesChecked).toEqual([]);
  expect(JSON.stringify(result)).not.toContain("tinyfish-server-test-key");
  const [raw, options] = tinyFishFetch.mock.calls[0];
  const url = new URL(String(raw));
  expect(url.origin).toBe("https://api.search.tinyfish.ai");
  expect(url.searchParams.has("include_domains")).toBe(false);
  expect(options).toMatchObject({ redirect: "error", credentials: "omit", cache: "no-store",
    headers: { "X-API-Key": "tinyfish-server-test-key" } });
  expect(tinyFishFetch).toHaveBeenCalledTimes(1);
});

it("enforces TinyFish suppression and authentication before sending a query", async () => {
  vi.stubEnv("TINYFISH_API_KEY", "tinyfish-server-test-key");
  const tinyFishFetch = vi.fn();
  const input = { fullName: "Alex Morgan", domain: "example.org", tinyFish: true };
  await expect(findProfessionalEmail(input, { config: config() }, { tinyFishFetch })).rejects.toMatchObject({ status: 401 });
  await expect(findProfessionalEmail(input, { config: config({ DISCOVERY_BLOCKED_DOMAINS: "example.org" }), userId: "tester" }, { tinyFishFetch }))
    .rejects.toMatchObject({ status: 403 });
  expect(tinyFishFetch).not.toHaveBeenCalled();
});

it("shares the TinyFish hourly and daily budgets across connections", () => {
  const first = new WaitlistStore(database), second = new WaitlistStore(database);
  try {
    for (let hour = 0; hour < 2; hour++) {
      for (let i = 0; i < 20; i++) expect(first.reserveTinyFish(1000 + hour * 3600000)).toBe(true);
      expect(second.reserveTinyFish(1001 + hour * 3600000)).toBe(false);
    }
    for (let i = 0; i < 10; i++) expect(first.reserveTinyFish(7201000)).toBe(true);
    expect(second.reserveTinyFish(7201001)).toBe(false);
    expect(second.reserveTinyFish(86401000)).toBe(true);
  } finally { first.close(); second.close(); }
});

it("charges both TinyFish query variants through the shared service budget", async () => {
  vi.stubEnv("TINYFISH_API_KEY", "tinyfish-server-test-key");
  const tinyFishFetch = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ results: [] }));
  const result = await findProfessionalEmail({ fullName: "Alex Morgan", domain: "example.org", tinyFish: true },
    { config: config(), userId: "tester" }, { tinyFishFetch, transport: async () => { throw new Error("offline"); } });
  expect(result.tinyFish).toMatchObject({ requests: 2, checked: 0, matched: 0 });
  expect(tinyFishFetch).toHaveBeenCalledTimes(2);
  const db = new DatabaseSync(database);
  try {
    expect(db.prepare("SELECT count FROM rate_limits WHERE key='tinyfish:global:hour'").get()).toMatchObject({ count: 2 });
    expect(db.prepare("SELECT count FROM rate_limits WHERE key='tinyfish:global:day'").get()).toMatchObject({ count: 2 });
  } finally { db.close(); }
});

it("bounds TinyFish responses and never retries allowance failures", async () => {
  for (const status of [401, 402, 429, 503]) {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response("failure", { status }));
    const result = await searchTinyFish("Alex Morgan", "example.org", AbortSignal.timeout(5000), "key", request);
    expect(result).toMatchObject({ checked: 0, matches: [], issue: expect.any(String) });
    expect(request).toHaveBeenCalledTimes(1);
  }
  for (const content of ["not json", JSON.stringify({ results: "invalid" }), "x".repeat(512001)]) {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(content));
    expect(await searchTinyFish("Alex Morgan", "example.org", AbortSignal.timeout(5000), "key", request))
      .toMatchObject({ checked: 0, matches: [], issue: "TinyFish is unavailable." });
  }
  const request = vi.fn<typeof fetch>();
  expect(await searchTinyFish("Alex Morgan", "example.org", AbortSignal.abort(), "key", request))
    .toMatchObject({ checked: 0, issue: "TinyFish lookup stopped or timed out." });
  expect(request).not.toHaveBeenCalled();
});

it("gates company lookup and never forwards the finder payload to Wikidata", async () => {
  const input = { action: "companies", companyName: "Example" };
  const provider = vi.fn(async () => Response.json({ search: [] }));
  const context = { config: config({ FEATURE_COMPANY_SEARCH: "true" }), userId: "test-user" };
  await expect(findCompanies(input, { config: config(), userId: "test-user" }, provider)).rejects.toMatchObject({ status: 404 });
  await expect(findCompanies(input, { config: context.config }, provider)).rejects.toMatchObject({ status: 401 });
  await expect(findCompanies({ ...input, fullName: "Alex Morgan" }, context, provider)).rejects.toMatchObject({ status: 400 });
  expect(provider).not.toHaveBeenCalled();
  await expect(findCompanies(input, context, provider)).resolves.toMatchObject({ candidates: [] });
  expect(provider).toHaveBeenCalledTimes(1);
});

it("applies release policy in the shared service before any network operation", async () => {
  const transport = vi.fn();
  await expect(findProfessionalEmail({ ...query, domain: "example.org" }, { config: config({ APP_RELEASE_MODE: "waitlist" }) }, { transport })).rejects.toMatchObject({ status: 404 });
  expect(transport).not.toHaveBeenCalled();
});
it("supports operator suppression without retaining queries", async () => {
  const transport = vi.fn();
  await expect(findProfessionalEmail({ ...query, domain: "example.org" }, {
    config: config({ DISCOVERY_BLOCKED_DOMAINS: "example.org" }), userId: "test-user",
  }, { transport })).rejects.toMatchObject({ status: 403 });
  expect(transport).not.toHaveBeenCalled();
  await findProfessionalEmail(query, { config: config(), userId: "test-user" });
  const db = new DatabaseSync(database);
  try {
    expect(db.prepare("SELECT * FROM waitlist").all()).toEqual([]);
    const counters = JSON.stringify(db.prepare("SELECT * FROM rate_limits").all());
    expect(counters).not.toContain(query.fullName);
    expect(counters).not.toContain(query.companyName);
  } finally { db.close(); }
});
it("shares per-domain quotas across separate connections and expires them", () => {
  const first = new WaitlistStore(database), second = new WaitlistStore(database);
  try {
    for (let i = 0; i < 6; i++) (i % 2 ? first : second).consumeDiscoveryQuota("example.org", "caller", 1000);
    expect(() => first.consumeDiscoveryQuota("example.org", "caller", 1000)).toThrow();
    expect(() => second.consumeDiscoveryQuota("different.org", "caller", 1000)).not.toThrow();
    expect(() => first.consumeDiscoveryQuota("example.org", "caller", 3_601_001)).not.toThrow();
  } finally { first.close(); second.close(); }
});
it("limits concurrent searches inside the shared service", async () => {
  const controller = new AbortController();
  const transport: PublicTransport = (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(new Error("Canceled")), { once: true });
  });
  const signal = controller.signal;
  const first = findProfessionalEmail({ ...query, domain: "example.org" }, { config: config(), userId: "test-user", signal }, { transport });
  const second = findProfessionalEmail({ ...query, domain: "different.org" }, { config: config(), userId: "test-user", signal }, { transport });
  await expect(findProfessionalEmail({ ...query, domain: "third.org" }, { config: config(), userId: "test-user" }, { transport })).rejects.toMatchObject({ status: 503 });
  controller.abort();
  const settled = await Promise.allSettled([first, second]);
  expect(settled.every(result => result.status === "rejected")).toBe(true);
});
it("enforces same-origin requests, validates bodies and asks for a domain without crawling", async () => {
  expect((await POST(request(query, "https://other.example"))).status).toBe(403);
  const response = await POST(request(query));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toMatchObject({ status: "needs_domain", results: [] });
  expect((await POST(request({ ...query, fullName: "" }))).status).toBe(400);
  expect((await POST(request({ ...query, url: "https://example.org/" }))).status).toBe(400);
  expect((await GET()).status).toBe(405);
  vi.stubEnv("APP_RELEASE_MODE", "maintenance");
  expect((await POST(request(query))).status).toBe(404);
  expect((await GET()).status).toBe(404);
});
it("honors a persisted release override and trusted-proxy configuration", async () => {
  const store = new WaitlistStore(database);
  try { store.setReleaseMode("maintenance", 0); } finally { store.close(); }
  expect((await POST(request(query))).status).toBe(404);
  const reset = new WaitlistStore(database);
  try { reset.setReleaseMode("public", 1); } finally { reset.close(); }
  vi.stubEnv("TRUSTED_CLIENT_IP_HEADER", "x-real-ip");
  expect((await POST(request(query))).status).toBe(400);
  const req = request(query);
  req.headers.set("x-real-ip", "203.0.113.8");
  expect((await POST(req)).status).toBe(200);
});

it("requires a valid session before processing discovery input", async () => {
  sessionMock.mockResolvedValueOnce(null);
  expect((await POST(request(query))).status).toBe(401);
});
