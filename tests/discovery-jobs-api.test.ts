import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { POST, GET, DELETE } from "../src/app/api/discovery-jobs/route";
import { GET as dataGet, DELETE as dataDelete } from "../src/app/api/discovery-data/route";
import { POST as suppress } from "../src/app/api/admin/discovery-suppressions/route";
import { DiscoveryStore } from "../src/server/discovery/store";

const session = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: session } } }));
vi.mock("../src/server/discovery/jobs", () => ({ startDiscoveryWorker: vi.fn(), cancelRunningJob: vi.fn() }));
let directory: string, path: string;
const origin = "http://localhost:3000";
const input = { fullName: "Alex Morgan", domain: "example.org", tinyFish: true };
const request = (method: string, route: string, body?: unknown, headers = {}) => new Request(origin + route, {
  method, headers: { origin, "content-type": "application/json", ...headers }, ...(body ? { body: JSON.stringify(body) } : {}),
});
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "knockmail-job-api-")); path = join(directory, "isolated.sqlite");
  session.mockResolvedValue({ user: { id: "one" } });
  for (const [key, value] of Object.entries({ WAITLIST_DB_PATH: path, APP_ORIGIN: origin, NODE_ENV: "test", APP_RELEASE_MODE: "public_beta",
    FEATURE_EMAIL_FINDER: "true", DISCOVERY_PERSISTENCE_ENABLED: "true", DISCOVERY_JOBS_ENABLED: "true", DISCOVERY_BLOCKED_DOMAINS: "", TRUSTED_CLIENT_IP_HEADER: "", ADMIN_EXPORT_TOKEN: "a".repeat(40) })) vi.stubEnv(key, value);
});
afterEach(() => {
  vi.unstubAllEnvs(); vi.restoreAllMocks();
  const target = resolve(directory);
  if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("knockmail-job-api-")) throw new Error("Unsafe cleanup path");
  rmSync(target, { recursive: true, force: true });
});
it("requires authentication, same-origin submission and explicit retention consent", async () => {
  session.mockResolvedValueOnce(null);
  expect((await POST(request("POST", "/api/discovery-jobs", { consent: true, retentionHours: 24, input }))).status).toBe(401);
  expect((await POST(request("POST", "/api/discovery-jobs", { consent: true, retentionHours: 24, input }, { origin: "https://other.org" }))).status).toBe(403);
  expect((await POST(request("POST", "/api/discovery-jobs", { input }))).status).toBe(400);
  vi.stubEnv("APP_RELEASE_MODE", "waitlist");
  expect((await POST(request("POST", "/api/discovery-jobs", { consent: true, retentionHours: 24, input }))).status).toBe(404);
});
it("deduplicates queued work and prevents cross-owner reads and cancellation", async () => {
  const first = await POST(request("POST", "/api/discovery-jobs", { consent: true, retentionHours: 24, input }));
  expect(first.status).toBe(202); const { id } = await first.json();
  const again = await POST(request("POST", "/api/discovery-jobs", { consent: true, retentionHours: 24, input: { domain: input.domain, fullName: "ALEX MORGAN", tinyFish: true } }));
  expect(await again.json()).toMatchObject({ id, duplicate: true });
  session.mockResolvedValue({ user: { id: "two" } });
  expect((await GET(request("GET", "/api/discovery-jobs?id=" + id))).status).toBe(404);
  expect((await DELETE(request("DELETE", "/api/discovery-jobs", { id }))).status).toBe(404);
  session.mockResolvedValue({ user: { id: "one" } });
  expect((await DELETE(request("DELETE", "/api/discovery-jobs", { id }))).status).toBe(200);
  expect(await (await GET(request("GET", "/api/discovery-jobs?id=" + id))).json()).toMatchObject({ state: "cancelled" });
});
it("allows owners to erase saved data even when new discovery is disabled", async () => {
  const store = new DiscoveryStore(path);
  store.enqueue("one", input, 24); store.enqueue("two", input, 24); store.close();
  vi.stubEnv("APP_RELEASE_MODE", "maintenance"); vi.stubEnv("DISCOVERY_JOBS_ENABLED", "false"); vi.stubEnv("DISCOVERY_PERSISTENCE_ENABLED", "false");
  expect((await dataDelete(request("DELETE", "/api/discovery-data"))).status).toBe(200);
  expect(await (await dataGet(request("GET", "/api/discovery-data"))).json()).toMatchObject({ contacts: [], jobs: [], verifications: [] });
  const remaining = new DiscoveryStore(path);
  try { expect(remaining.list("two").jobs).toHaveLength(1); } finally { remaining.close(); }
});
it("restricts global suppression to operator credentials and enforces it before queuing", async () => {
  expect((await suppress(request("POST", "/api/admin/discovery-suppressions", { kind: "domain", value: input.domain }))).status).toBe(401);
  expect((await suppress(request("POST", "/api/admin/discovery-suppressions", { kind: "domain", value: input.domain }, { authorization: "Bearer " + "a".repeat(40) }))).status).toBe(200);
  expect((await POST(request("POST", "/api/discovery-jobs", { consent: true, retentionHours: 24, input }))).status).toBe(403);
});
