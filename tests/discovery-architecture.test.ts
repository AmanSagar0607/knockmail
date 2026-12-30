import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DiscoveryStore } from "../src/server/discovery/store";
import { parseConfig } from "../src/server/config-schema";
import { findProfessionalEmail } from "../src/server/discovery/service";
import { ProviderRunner } from "../src/server/discovery/providers";
import { assessEvidence } from "../src/server/discovery/evidence";
import { runNextDiscoveryJob } from "../src/server/discovery/jobs";
import { exclusiveDiscovery } from "../src/server/discovery/inflight";
import type { DiscoveryResponse } from "../src/lib/discovery";

let directory: string, path: string, now: number;
beforeEach(() => { directory = mkdtempSync(join(tmpdir(), "knockmail-architecture-")); path = join(directory, "isolated.sqlite"); now = 1000; });
afterEach(() => {
  vi.restoreAllMocks();
  const target = resolve(directory);
  if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("knockmail-architecture-")) throw new Error("Unsafe cleanup path");
  rmSync(target, { recursive: true, force: true });
});
const input = { fullName: "Alex Morgan", domain: "example.org" };
const evidence = { url: "https://example.org/team", excerpt: "Alex Morgan alexm@example.org", observedAt: "2026-12-30T00:00:00Z" };
const contact = { email: "alexm@example.org", evidence: [evidence] };
const result: DiscoveryResponse = { status: "not_found", query: input, results: [], sourcesChecked: [], checkedAt: evidence.observedAt, limitations: [] };
const config = (extra: Record<string, string> = {}) => parseConfig({ APP_RELEASE_MODE: "public_beta", FEATURE_EMAIL_FINDER: "true", WAITLIST_DB_PATH: path, ...extra });
const dependencies = { mx: async () => "present" as const, transport: vi.fn(async (url: URL) => ({ url: url.href, status: url.pathname === "/" ? 200 : 404, contentType: "text/html", body: url.pathname === "/" ? '<article><h2>Alex Morgan</h2><a href="mailto:alexm@example.org">Email</a></article>' : "" })) };

it("keeps persistence/jobs off by default and validates retention/concurrency dependencies", () => {
  expect(config().discovery).toMatchObject({ persistence: false, jobs: false, retentionHours: 24 });
  expect(() => config({ DISCOVERY_JOBS_ENABLED: "true" })).toThrow("requires");
  expect(() => config({ DISCOVERY_RETENTION_HOURS: "169" })).toThrow();
  expect(() => config({ DISCOVERY_PROVIDER_CONCURRENCY: "20" })).toThrow();
});

it("deduplicates owner-scoped contacts and evidence, then expires them and cascades sources", () => {
  const store = new DiscoveryStore(path, () => now);
  try {
    store.saveContacts("one", input.domain, [contact, contact], 1, input.fullName);
    expect(store.list("one").contacts).toHaveLength(1);
    expect(store.list("two").contacts).toHaveLength(0);
    now += 3_600_001;
    expect(store.list("one").contacts).toHaveLength(0);
    const db = new DatabaseSync(path);
    try { expect(db.prepare("SELECT COUNT(*) AS n FROM discovery_sources").get()).toMatchObject({ n: 0 }); } finally { db.close(); }
  } finally { store.close(); }
});

it("erasure fences in-flight retention and cannot delete a different owner's data", () => {
  const store = new DiscoveryStore(path, () => now);
  try {
    const version = store.ownerVersion("one");
    store.saveContacts("two", input.domain, [contact], 1);
    store.erase("one");
    store.saveContacts("one", input.domain, [contact], 1, input.fullName, version);
    expect(store.list("one").contacts).toHaveLength(0);
    expect(store.list("two").contacts).toHaveLength(1);
  } finally { store.close(); }
});

it("persists suppression as keyed values, rejects subdomains and prevents re-storage", () => {
  const store = new DiscoveryStore(path, () => now);
  try {
    store.saveContacts("one", input.domain, [contact], 1, input.fullName);
    store.suppress("email", contact.email);
    expect(store.list("one").contacts).toHaveLength(0);
    store.saveContacts("one", input.domain, [contact], 1);
    expect(store.list("one").contacts).toHaveLength(0);
    store.suppress("domain", input.domain);
    expect(store.isSuppressed("domain", "team.example.org")).toBe(true);
    const db = new DatabaseSync(path);
    try { expect(JSON.stringify(db.prepare("SELECT * FROM discovery_suppressions").all())).not.toContain("example.org"); } finally { db.close(); }
  } finally { store.close(); }
});

it("does not persist normal finder results and requires enabled explicit opt-in", async () => {
  const context = { config: config(), userId: "one" };
  await findProfessionalEmail(input, context, dependencies);
  const store = new DiscoveryStore(path);
  try { expect(store.list("one").contacts).toHaveLength(0); } finally { store.close(); }
  await expect(findProfessionalEmail({ ...input, remember: true }, context, dependencies)).rejects.toMatchObject({ status: 400 });
  await findProfessionalEmail({ ...input, remember: true }, { ...context, config: config({ DISCOVERY_PERSISTENCE_ENABLED: "true" }) }, dependencies);
  const saved = new DiscoveryStore(path);
  try { expect(saved.list("one").contacts).toHaveLength(1); expect(saved.list("two").contacts).toHaveLength(0); } finally { saved.close(); }
});

it("checks persistent person/domain suppression before contacting providers and filters suppressed emails", async () => {
  const store = new DiscoveryStore(path);
  store.suppress("person", store.personKey(input.fullName, input.domain)); store.close();
  const transport = vi.fn();
  await expect(findProfessionalEmail(input, { config: config(), userId: "one" }, { transport })).rejects.toMatchObject({ status: 403 });
  expect(transport).not.toHaveBeenCalled();
  const second = new DiscoveryStore(path); second.unsuppress("person", second.personKey(input.fullName, input.domain)); second.suppress("email", contact.email); second.close();
  expect((await findProfessionalEmail(input, { config: config(), userId: "one" }, dependencies)).results).toEqual([]);
});

it("deduplicates active jobs, enforces capacity and prevents cross-owner job access", () => {
  const store = new DiscoveryStore(path, () => now);
  try {
    const job = store.enqueue("one", input, 1);
    expect(store.enqueue("one", input, 1)).toEqual({ id: job.id, duplicate: true });
    expect(store.job("two", job.id)).toBeUndefined();
    store.enqueue("one", { ...input, fullName: "Sam Jones" }, 1);
    store.enqueue("one", { ...input, fullName: "Pat Smith" }, 1);
    expect(() => store.enqueue("one", { ...input, fullName: "Other Person" }, 1)).toThrow("job_capacity");
  } finally { store.close(); }
});

it("recovers crashed leases with fencing and never lets stale workers finish or canceled jobs reappear", () => {
  const first = new DiscoveryStore(path, () => now), second = new DiscoveryStore(path, () => now);
  try {
    const queued = first.enqueue("one", input, 1), old = first.claim()!;
    expect(second.claim()).toBeUndefined();
    now += 90_001;
    const recovered = second.claim()!;
    expect(recovered.id).toBe(queued.id);
    expect(first.finish(old.id, old.token, result)).toBe(false);
    expect(second.heartbeat(recovered.id, recovered.token, { provider: "tinyfish", state: "running" })).toBe(true);
    expect(first.cancel("one", recovered.id)).toBe(true);
    expect(second.finish(recovered.id, recovered.token, result)).toBe(false);
    expect(first.job("one", queued.id)?.state).toBe("cancelled");
  } finally { first.close(); second.close(); }
});

it("expires job inputs/results and erases a queued job before it can be claimed", () => {
  const store = new DiscoveryStore(path, () => now);
  try {
    const first = store.enqueue("one", input, 1); now += 3_600_001;
    expect(store.job("one", first.id)).toBeUndefined();
    store.enqueue("one", input, 1); store.erase("one");
    expect(store.claim()).toBeUndefined();
  } finally { store.close(); }
});

it("shares host pacing reservations across database connections", () => {
  const a = new DiscoveryStore(path, () => now), b = new DiscoveryStore(path, () => now);
  try { expect(a.pace("example.org", 1000)).toBe(now); expect(b.pace("example.org", 1000)).toBe(now + 1000); expect(b.pace("other.org", 1000)).toBe(now); }
  finally { a.close(); b.close(); }
});

it("bounds optional provider concurrency and reports metadata without contact queries", async () => {
  const events: unknown[] = []; let active = 0, maximum = 0;
  const runner = new ProviderRunner(AbortSignal.timeout(5000), event => events.push(event), 2);
  await Promise.all((["tinyfish", "github", "gitlab"] as const).map(id => runner.run(id, async () => {
    maximum = Math.max(maximum, ++active); await new Promise(resolve => setTimeout(resolve, 5)); active--; return { checked: 1 };
  })));
  expect(maximum).toBe(2); expect(JSON.stringify(events)).not.toContain(input.fullName);
  expect(assessEvidence([{ ...evidence, snippet: true, provider: "tinyfish" }])).toMatchObject({ basis: "search_snippet", probability: "not_calibrated", identity: "unconfirmed" });
});

it("runs durable jobs through the shared execution entrypoint without an independent retention copy", async () => {
  const store = new DiscoveryStore(path);
  const db = new DatabaseSync(path); db.exec('CREATE TABLE "user"(id TEXT PRIMARY KEY); INSERT INTO "user" VALUES(\'one\')'); db.close();
  const job = store.enqueue("one", { ...input, remember: true }, 1); store.close();
  const execute = vi.fn().mockResolvedValue(result);
  await runNextDiscoveryJob(config({ DISCOVERY_PERSISTENCE_ENABLED: "true", DISCOVERY_JOBS_ENABLED: "true" }), execute);
  expect(execute.mock.calls[0][0]).toMatchObject({ remember: false });
  const completed = new DiscoveryStore(path);
  try { expect(completed.job("one", job.id)?.state).toBe("completed"); expect(completed.list("one").contacts).toEqual([]); } finally { completed.close(); }
});

it("fences partial evidence and removes snapshots when jobs are canceled or suppressed", () => {
  const store = new DiscoveryStore(path, () => now);
  try {
    const job = store.enqueue("one", input, 1), claim = store.claim()!;
    expect(store.updatePartial(claim.id, claim.token, [contact])).toBe(true);
    expect(store.job("one", job.id)?.partial).toHaveLength(1);
    expect(store.job("two", job.id)).toBeUndefined();
    store.cancel("one", job.id);
    expect(store.job("one", job.id)?.partial).toEqual([]);
    expect(store.updatePartial(claim.id, claim.token, [contact])).toBe(false);
    const other = store.enqueue("two", { ...input, fullName: "Different Person" }, 1);
    const next = store.enqueue("one", input, 1), active = store.claim()!;
    // FIFO may claim the other owner's earlier job; the targeted snapshot must still be removable.
    if (active.id !== next.id) store.finish(active.id, active.token, result);
    const target = active.id === next.id ? active : store.claim()!;
    store.updatePartial(target.id, target.token, [contact]);
    store.suppress("email", contact.email);
    expect(store.job("one", next.id)).toBeUndefined();
    expect(store.job("two", other.id)).toBeDefined();
  } finally { store.close(); }
});

it("deduplicates only active per-owner queries and releases the guard after completion", async () => {
  let finish!: () => void;
  const pending = exclusiveDiscovery("one", input, () => new Promise<void>(resolve => { finish = resolve; }));
  await expect(exclusiveDiscovery("one", { ...input, fullName: "ALEX MORGAN" }, async () => {})).rejects.toMatchObject({ status: 409 });
  await expect(exclusiveDiscovery("two", input, async () => "other-owner")).resolves.toBe("other-owner");
  finish(); await pending;
  await expect(exclusiveDiscovery("one", input, async () => "new-search")).resolves.toBe("new-search");
});
