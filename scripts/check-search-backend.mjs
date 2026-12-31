import "./register-typescript.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:net";

if (!process.argv.includes("--live")) throw new Error("Pass --live to fetch four public Wikidata records. No paid providers are used.");
const directory = resolve("data", "search-check-" + new Date().toISOString().replaceAll(":", "-") + "-" + randomUUID().slice(0, 8));
assert(directory.startsWith(resolve("data") + sep)); mkdirSync(directory, { recursive: true });
const probe = createServer();
await new Promise((resolve, reject) => { probe.once("error", reject); probe.listen(0, "127.0.0.1", resolve); });
const port = probe.address().port; await new Promise(resolve => probe.close(resolve));
const origin = `http://localhost:${port}`, adminToken = randomBytes(32).toString("hex");
Object.assign(process.env, {
  NODE_ENV: "development", KNOCKMAIL_AUTH_E2E: "true", KNOCKMAIL_DISCOVERY_E2E: "false", KNOCKMAIL_VERIFICATION_E2E: "false", KNOCKMAIL_DOMAIN_SEARCH_E2E: "false",
  APP_ORIGIN: origin, BETTER_AUTH_URL: origin, APP_RELEASE_MODE: "public_beta", BETTER_AUTH_SECRET: randomBytes(32).toString("base64"), ADMIN_EXPORT_TOKEN: adminToken,
  WAITLIST_DB_PATH: directory + "/auth.sqlite", SEARCH_INDEX_DB_PATH: directory + "/index.sqlite", FEATURE_PEOPLE_SEARCH: "true", FEATURE_EMAIL_FINDER: "false", FEATURE_EMAIL_VERIFIER: "false", FEATURE_DOMAIN_SEARCH: "false", FEATURE_COMPANY_SEARCH: "false",
  DISCOVERY_JOBS_ENABLED: "false", DISCOVERY_PERSISTENCE_ENABLED: "false", HASDATA_API_KEY: "", TINYFISH_API_KEY: "", TRUSTED_CLIENT_IP_HEADER: "",
});
const { auth } = await import("../src/lib/auth.ts");
const { getMigrations } = await import("better-auth/db/migration"); await (await getMigrations(auth.options)).runMigrations();
const { runIndexJob } = await import("../src/server/search/worker.ts");
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], { env: process.env, stdio: "ignore", windowsHide: true });
let cookie = "", userId;
const headers = () => ({ Origin: origin, "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) });
const post = (path, body, extra = {}) => fetch(origin + path, { method: "POST", headers: { ...headers(), ...extra }, body: JSON.stringify(body), signal: AbortSignal.timeout(40_000) });
const admin = (method, path = "/api/admin/search-index", body) => fetch(origin + path, { method, headers: { Origin: origin, Authorization: "Bearer " + adminToken, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(40_000) });
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (server.exitCode !== null) throw new Error("The isolated server did not start. Build with KNOCKMAIL_AUTH_E2E=true first and ensure the selected local port is available.");
    try { const response = await fetch(origin + "/api/auth/get-session"); if (response.ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert(ready, "The isolated server was not ready."); await new Promise(resolve => setTimeout(resolve, 1000));
  assert.equal((await post("/api/search/people", { q: "Tim" })).status, 401);
  assert.equal((await fetch(origin + "/api/admin/search-index")).status, 401);
  const signup = await post("/api/auth/sign-up/email", { name: "Backend Test", email: `search-${randomUUID()}@example.org`, password: randomUUID() + "Aa!" });
  assert.equal(signup.status, 200); const account = await signup.json(); userId = account.user.id;
  cookie = signup.headers.getSetCookie().map(item => item.split(";")[0]).join("; "); assert(cookie);
  assert.equal((await post("/api/search/people", { q: "Tim" }, { Origin: "https://other.example" })).status, 403);
  assert.equal((await post("/api/search/people", { q: "Tim", rawSql: "SELECT 1" })).status, 400);
  assert.equal((await post("/api/search/people", { q: "name:Tim OR 1" })).status, 400);
  const enqueue = await admin("POST", undefined, { ids: ["Q80", "Q34253", "Q2283", "Q312"] }); assert.equal(enqueue.status, 202);
  const job = await enqueue.json(), started = performance.now();
  assert.equal(await runIndexJob(process.env.SEARCH_INDEX_DB_PATH, new AbortController().signal), true);
  const ingestionMs = Math.round(performance.now() - started), jobResponse = await admin("GET", `/api/admin/search-index?job=${job.id}`), completed = await jobResponse.json();
  if(completed.state !== "complete") writeFileSync(directory + "/failure.json", JSON.stringify({state:completed.state,attempts:completed.attempts,available:completed.available,error:completed.error},null,2));
  assert.equal(completed.state, "complete", "Real Wikidata ingestion did not complete; inspect the saved failure.json and operator job status before retrying.");
  assert.equal(completed.result.indexed, 4); assert.equal(completed.result.skipped.length, 0);
  const cases = [["people", "Tim Berners-Lee", "wikidata:Q80"], ["people", "Linus Torvalds", "wikidata:Q34253"], ["companies", "Microsoft", "wikidata:Q2283"], ["companies", "Apple", "wikidata:Q312"]];
  const found = [];
  for (const [kind, q, expected] of cases) {
    const response = await post(`/api/search/${kind}`, { q }); assert.equal(response.status, 200);
    const result = await response.json(); assert(result.results.some(record => record.id === expected));
    const record = result.results.find(record => record.id === expected);
    assert.equal(record.source.license, "CC0-1.0"); assert.equal(record.source.provider, "wikidata");
    assert(!("email" in record)); found.push({ id: record.id, name: record.name, kind: record.kind, source: record.source.url });
  }
  const wall = [], processing = [], index = [];
  for (let i = 0; i < 20; i++) {
    const begin = performance.now(), response = await post("/api/search/people", { q: "Tim Berners-Lee" }); assert.equal(response.status, 200);
    const result = await response.json(); wall.push(performance.now() - begin); processing.push(result.timing.serverMs); index.push(result.timing.indexServiceMs);
  }
  const settings = await (await admin("GET", "/api/admin/settings")).json();
  assert.equal((await admin("PATCH", "/api/admin/settings", { mode: "maintenance", version: settings.version })).status, 200);
  assert.equal((await post("/api/search/people", { q: "Tim" })).status, 404);
  const paused = await (await admin("GET", "/api/admin/settings")).json();
  assert.equal((await admin("PATCH", "/api/admin/settings", { mode: "public", version: paused.version })).status, 200);
  const before = await (await admin("GET")).json();
  assert.equal((await admin("DELETE", undefined, { action: "suppress", id: "wikidata:Q312" })).status, 200);
  assert.equal((await (await post("/api/search/companies", { q: "Apple" })).json()).total, 0);
  let limited = false;
  for (let i = 0; i < 61; i++) { const response = await post("/api/search/people", { q: "Tim" }); if (response.status === 429) { limited = true; assert(response.headers.get("retry-after")); break; } assert.equal(response.status, 200); }
  assert(limited, "Per-user quota was not enforced.");
  const percentile = values => { const sorted = [...values].sort((a, b) => a - b); return Object.fromEntries([50, 95, 99].map(p => [`p${p}`, Math.round(sorted[Math.ceil(sorted.length * p / 100) - 1] * 100) / 100])); };
  const report = { scope: "Four real Wikidata items; local compiled Next server with development HTTP policy; sequential warm requests. Not a scale benchmark.", source: "wikidata", license: "CC0-1.0", records: found, ingestionMs, indexedBeforeSuppression: before.counts, samples: 20, milliseconds: { httpWall: percentile(wall), handler: percentile(processing), indexService: percentile(index) }, checks: { authentication: true, adminAuthentication: true, origin: true, inputValidation: true, releaseMaintenance: true, realIngestion: true, people: true, companies: true, suppression: true, quota: true }, paidProvidersUsed: 0 };
  writeFileSync(directory + "/report.json", JSON.stringify(report, null, 2) + "\n"); console.log(JSON.stringify({ ...report, report: directory + "/report.json" }, null, 2));
} finally {
  cookie = ""; server.kill(); await new Promise(resolve => { if (server.exitCode !== null) resolve(); else { server.once("exit", resolve); setTimeout(resolve, 3000).unref(); } });
  const db = new DatabaseSync(process.env.WAITLIST_DB_PATH);
  if (userId) { for (const table of ["session", "account"]) db.prepare(`DELETE FROM ${table} WHERE userId=?`).run(userId); db.prepare('DELETE FROM "user" WHERE id=?').run(userId); }
  const remainingUsers = Number(db.prepare('SELECT count(*) AS n FROM "user"').get().n); db.close(); assert.equal(remainingUsers, 0);
}
