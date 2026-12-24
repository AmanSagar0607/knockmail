import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { GET, PATCH } from "../src/app/api/admin/settings/route";
import { GET as list } from "../src/app/api/admin/waitlist/route";
import { POST } from "../src/app/api/waitlist/route";
import { getRuntimeConfig } from "../src/server/runtime-config";
import { WaitlistStore } from "../src/server/waitlist/store";

const token = "test-settings-token-32-characters-not-real";
let directory: string;
let path: string;
function request(method = "GET", body?: unknown, secret = token, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/admin/settings", { method, headers: {
    authorization: `Bearer ${secret}`, "content-type": "application/json", origin,
  }, body: body ? JSON.stringify(body) : undefined });
}
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "knockmail-settings-"));
  path = join(directory, "settings.sqlite");
  vi.stubEnv("WAITLIST_DB_PATH", path); vi.stubEnv("APP_RELEASE_MODE", "waitlist");
  vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("FEATURE_WAITLIST", "true");
  vi.stubEnv("ADMIN_EXPORT_TOKEN", token); vi.stubEnv("APP_ORIGIN", "http://localhost:3000");
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs(); vi.restoreAllMocks();
  const target = resolve(directory);
  if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("knockmail-settings-")) throw new Error("Unsafe test cleanup path");
  rmSync(target, { recursive: true, force: true });
});

it("requires admin authorization without exposing tokens", async () => {
  expect((await GET(request("GET", undefined, "wrong"))).status).toBe(401);
  expect((await PATCH(request("PATCH", { mode: "public", version: 0 }, "wrong"))).status).toBe(401);
  const response = await GET(request());
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.text()).not.toContain(token);
});
it("persists mode changes and denies stale updates", async () => {
  expect((await PATCH(request("PATCH", { mode: "public", version: 0 }))).status).toBe(200);
  expect(getRuntimeConfig().mode).toBe("public");
  const config = await (await GET(request())).json();
  expect(config).toMatchObject({ version: 1, effectiveMode: "public", publicExperienceReady: false });
  expect((await PATCH(request("PATCH", { mode: "waitlist", version: 0 }))).status).toBe(409);
  expect((await POST(new Request("http://localhost:3000/api/waitlist", { method: "POST" }))).status).toBe(503);
  expect((await PATCH(request("PATCH", { mode: "maintenance", version: 1 }))).status).toBe(200);
  expect(getRuntimeConfig().mode).toBe("maintenance");
  expect((await GET(request())).status).toBe(200);
  expect((await PATCH(request("PATCH", { mode: "waitlist", version: 2 }))).status).toBe(200);
  expect(getRuntimeConfig().mode).toBe("waitlist");
});
it("respects environment maintenance pin even with a saved public mode", async () => {
  await PATCH(request("PATCH", { mode: "public", version: 0 }));
  vi.stubEnv("APP_RELEASE_MODE", "maintenance");
  expect(getRuntimeConfig().mode).toBe("maintenance");
  expect((await PATCH(request("PATCH", { mode: "waitlist", version: 1 }))).status).toBe(409);
  expect(await (await GET(request())).json()).toMatchObject({ operatorPinned: true, effectiveMode: "maintenance" });
});
it("rejects invalid modes, extra fields and cross-origin changes", async () => {
  expect((await PATCH(request("PATCH", { mode: "public", version: 0 }, token, "https://other.example"))).status).toBe(403);
  for (const body of [{ mode: "launch", version: 0 }, { mode: "public" }, { mode: "public", version: 0, enableFinder: true }]) {
    expect((await PATCH(request("PATCH", body))).status).toBe(400);
  }
});
it("paginates protected waitlist records", async () => {
  const store = new WaitlistStore(path);
  try { for (let i = 0; i < 26; i++) store.signup({ email: `p${i}@example.com`, consent: true, referralSource: "", website: "" }); }
  finally { store.close(); }
  const req = (page: string) => new Request(`http://localhost:3000/api/admin/waitlist?format=json&page=${page}`, { headers: { authorization: `Bearer ${token}` } });
  const first = await (await list(req("1"))).json();
  expect(first.entries).toHaveLength(25); expect(first.count).toBe(26); expect(first.hasMore).toBe(true);
  expect((await (await list(req("2"))).json()).entries).toHaveLength(1);
  expect((await list(req("-1"))).status).toBe(400);
});
