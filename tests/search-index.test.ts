import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, basename, resolve } from "node:path";
import { SearchIndexStore, IndexRateLimitError } from "../src/server/search/store";
import { searchEntitySchema, searchInputSchema, keywordQuery, type SearchEntity } from "../src/server/search/schema";
import { WikidataAdapter, WikidataSourceError } from "../src/server/search/wikidata";
import { runIndexJob } from "../src/server/search/worker";
import { parseConfig, featureAvailable } from "../src/server/config-schema";
import { searchIndex } from "../src/server/search/service";

// Explicitly synthetic, isolated test records. These never enter the live index.
const now = Date.parse("2026-12-31T00:00:00Z");
function person(id = "Q900001", name = "Fixture Morgan"): SearchEntity {
  return { id: `wikidata:${id}`, kind: "person", name, headline: "fixture engineer", roles: ["engineer"], domains: [],
    employments: [{ companyId: "wikidata:Q900011", companyName: "Fixture Company", status: "reported_unverified" }],
    source: { provider: "wikidata", sourceId: id, url: `https://www.wikidata.org/wiki/${id}`, license: "CC0-1.0", observedAt: new Date(now).toISOString(), method: "wikidata-statements-v1" }, provenance: { name: [`https://www.wikidata.org/wiki/${id}`] }, limitations: ["Synthetic test fixture."] };
}
function company(): SearchEntity { return { ...person("Q900011", "Fixture Company"), kind: "company", headline: "", roles: [], domains: ["fixture.example"], employments: [] }; }
const query = (q: string, extra = {}) => searchInputSchema.parse({ q, ...extra });

it("expires persisted snapshot labels with their source snapshot", () => {
  const path = database();
  let store = new SearchIndexStore(path, () => now);
  store.commitLabels("snapshot", 0, 1, true, [["Q80", "Fixture label"], ["Q81", "Another label"]], now + 1000);
  expect(store.label("snapshot", "Q80")).toBe("Fixture label");
  store.suppress("wikidata:Q80");
  expect(store.label("snapshot", "Q80")).toBeUndefined();
  store.commitLabels("another", 0, 1, true, [["Q80", "Fixture label"]], now + 1000);
  expect(store.label("another", "Q80")).toBeUndefined();
  store.close();
  store = new SearchIndexStore(path, () => now + 1001);
  try {
    expect(store.label("snapshot", "Q81")).toBeUndefined();
    expect(store.labelProgress("snapshot")).toEqual({ offset: 0, complete: false });
  } finally { store.close(); }
});

it("refreshes only newer snapshot records and keeps suppressed entities removed", () => {
  const store = new SearchIndexStore(":memory:", () => now);
  try {
    const old = person();
    store.commitDump("old", 0, 1, [old]);
    const newer = { ...old, name: "Updated Fixture", source: { ...old.source, observedAt: new Date(now + 1000).toISOString() } };
    expect(store.commitDump("new", 0, 1, [newer]).indexed).toBe(1);
    expect(store.search("person", query("Updated")).total).toBe(1);
    expect(store.commitDump("stale", 0, 1, [old]).duplicates).toBe(1);
    expect(store.search("person", query("Updated")).total).toBe(1);
    store.suppress(old.id);
    expect(store.commitDump("suppressed", 0, 1, [newer]).suppressed).toBe(1);
    expect(store.search("person", query("Updated")).total).toBe(0);
  } finally { store.close(); }
});
const folders: string[] = [];
function database() { const folder = mkdtempSync(join(tmpdir(), "knockmail-index-")); folders.push(folder); return join(folder, "isolated.sqlite"); }
afterEach(() => { for (const folder of folders.splice(0)) {
  if (dirname(resolve(folder)) !== resolve(tmpdir()) || !basename(folder).startsWith("knockmail-index-")) throw new Error("Unexpected test cleanup directory.");
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
} });

describe("persistent professional index", () => {
  it("indexes separate kinds, retains provenance and applies exact filters", () => {
    const store = new SearchIndexStore(":memory:", () => now);
    try {
      store.importRecords([person(), company()]);
      expect(store.search("person", query("engineer", { role: "engineer", company: "Fixture Company" })).total).toBe(1);
      expect(store.search("person", query("engineer", { role: "designer" })).total).toBe(0);
      expect(store.search("company", query("Fixture", { domain: "fixture.example" })).results[0].source.license).toBe("CC0-1.0");
      expect(store.search("company", query("engineer")).total).toBe(0);
    } finally { store.close(); }
  });
  it("does not treat ended employment as a current-company filter", () => {
    const store = new SearchIndexStore(":memory:", () => now), record = person(); record.employments[0].end = "+2020-01-01T00:00:00Z";
    try { store.importRecords([record]); expect(store.search("person", query("engineer", { company: "Fixture Company" })).total).toBe(0); }
    finally { store.close(); }
  });
  it("persists updates atomically without duplicate or stale full-text rows", () => {
    const path = database(); let store = new SearchIndexStore(path, () => now);
    store.importRecords([person()]); store.close(); store = new SearchIndexStore(path, () => now);
    try { store.importRecords([person("Q900001", "Changed Fixture")]); expect(store.search("person", query("Morgan")).total).toBe(0); expect(store.search("person", query("Changed")).total).toBe(1); }
    finally { store.close(); }
  });
  it("uses stable relevance cursors and rejects different or stale searches", () => {
    const store = new SearchIndexStore(":memory:", () => now);
    try {
      store.importRecords([person(), person("Q900002"), person("Q900003")]);
      const first = store.search("person", query("Fixture", { limit: 1 }));
      const second = store.search("person", query("Fixture", { limit: 1, cursor: first.nextCursor }));
      const third = store.search("person", query("Fixture", { limit: 1, cursor: second.nextCursor }));
      expect(new Set([first, second, third].map(result => result.results[0].id)).size).toBe(3); expect(third.nextCursor).toBeNull();
      expect(() => store.search("person", query("different", { limit: 1, cursor: first.nextCursor }))).toThrow("different search");
      store.importRecords([person("Q900004")]);
      expect(() => store.search("person", query("Fixture", { limit: 1, cursor: first.nextCursor }))).toThrow("index changed");
    } finally { store.close(); }
  });
  it("rejects query operators and unsupported fields without executing query text", () => {
    expect(() => keywordQuery("name:foo OR bar")).toThrow("plain keywords");
    expect(searchInputSchema.safeParse({ q: "Fixture", rawSql: "DROP TABLE search_entities" }).success).toBe(false);
    const store = new SearchIndexStore(":memory:", () => now);
    try { store.importRecords([person()]); expect(store.search("person", query("'; DROP TABLE search_entities --")).total).toBe(0); expect(store.search("person", query("Fixture")).total).toBe(1); }
    finally { store.close(); }
  });
  it("rolls back the entire batch on invalid canonical records", () => {
    const store = new SearchIndexStore(":memory:", () => now);
    try { expect(() => store.importRecords([person(), { ...person("Q900002"), email: "hidden@fixture.example" } as SearchEntity])).toThrow(); expect(store.search("person", query("Fixture")).total).toBe(0); }
    finally { store.close(); }
  });
  it("persists suppression and prevents reindexing a removed record", () => {
    const path = database(); let store = new SearchIndexStore(path, () => now);
    store.importRecords([person()]); expect(store.suppress(person().id).removed).toBe(1); store.close(); store = new SearchIndexStore(path, () => now);
    try { expect(store.importRecords([person()])).toEqual({ indexed: 0, suppressed: 1 }); expect(store.search("person", query("Fixture")).total).toBe(0); }
    finally { store.close(); }
  });
  it("excludes records older than the declared freshness window", () => {
    let clock = now; const store = new SearchIndexStore(":memory:", () => clock);
    try { store.importRecords([person()]); clock += 31 * 86_400_000; expect(store.search("person", query("Fixture")).total).toBe(0); }
    finally { store.close(); }
  });
  it("applies persistent per-user limits without storing raw query text", () => {
    const store = new SearchIndexStore(":memory:", () => now);
    try { for (let i = 0; i < 60; i++) store.reserveSearch("fixture-owner"); expect(() => store.reserveSearch("fixture-owner")).toThrow(IndexRateLimitError); expect(() => store.reserveSearch("other-owner")).not.toThrow(); }
    finally { store.close(); }
  });
});

describe("indexing queue", () => {
  it("deduplicates active jobs and recovers at most two worker leases", () => {
    let clock = now; const store = new SearchIndexStore(":memory:", () => clock);
    try {
      const enqueued = store.enqueue(["Q900001"]); expect(store.enqueue(["Q900001"]).id).toBe(enqueued.id);
      const first = store.claim()!; expect(store.claim()).toBeUndefined(); clock += 91_000;
      const retry = store.claim()!; expect(retry.attempts).toBe(2); expect(store.complete(first, [person()], [])).toBe(false);
      clock += 91_000; expect(store.claim()).toBeUndefined(); expect(store.job(enqueued.id)?.state).toBe("failed");
    } finally { store.close(); }
  });
  it("a running job cannot commit records after cancellation", async () => {
    const path = database(), store = new SearchIndexStore(path); const job = store.enqueue(["Q900001"]);
    try {
      await runIndexJob(path, new AbortController().signal, { id: "wikidata", collect: async () => { store.cancel(job.id); return { records: [person()], skipped: [] }; } });
      expect(store.job(job.id)?.state).toBe("canceled"); expect(store.search("person", query("Fixture")).total).toBe(0);
    } finally { store.close(); }
  });
  it("commits a complete batch and records failures for delayed retry", async () => {
    const path = database(), store = new SearchIndexStore(path); const job = store.enqueue(["Q900001"]);
    try {
      await runIndexJob(path, new AbortController().signal, { id: "wikidata", collect: async () => ({ records: [{ ...person(), source: { ...person().source, observedAt: new Date().toISOString() } }], skipped: [] }) });
      expect(store.job(job.id)?.state).toBe("complete"); expect(store.search("person", query("Fixture")).total).toBe(1);
      const failed = store.enqueue(["Q900002"]); await runIndexJob(path, new AbortController().signal, { id: "wikidata", collect: async () => { throw new WikidataSourceError(120); } });
      expect(store.job(failed.id)).toMatchObject({ state: "queued", attempts: 1 }); expect(store.claim()).toBeUndefined();
    } finally { store.close(); }
  });
});

const value = (item: unknown) => ({ rank: "normal", mainsnak: { datavalue: { value: item } } });
it("projects only explicit professional fields from Wikidata and validates source identity", async () => {
  const requests: URL[] = [];
  const fetcher = (async (raw: URL | string | Request, options?: RequestInit) => {
    const url = new URL(String(raw)); requests.push(url); expect(options?.redirect).toBe("error"); expect(url.searchParams.get("maxlag")).toBe("5");
    const entities = requests.length === 1 ? {
      Q900001: { id: "Q900001", labels: { en: { value: "Fixture Morgan" } }, claims: { P31: [value({ id: "Q5" })], P106: [value({ id: "Q900020" })], P108: [value({ id: "Q900011" })], P569: [value({ time: "+1980-01-01" })], P968: [value("mailto:private@fixture.example")] } },
      Q900011: { id: "Q900011", labels: { en: { value: "Fixture Company" } }, claims: { P31: [value({ id: "Q4830453" })], P856: [value("https://www.fixture-company.com/team")] } },
      Q900099: { id: "Q900099", labels: { en: { value: "Fixture landmark" } }, claims: { P31: [value({ id: "Q41176" })] } },
    } : { Q900020: { id: "Q900020", labels: { en: { value: "engineer" } } } };
    return Response.json({ entities });
  }) as typeof fetch;
  const result = await new WikidataAdapter(fetcher).collect(["Q900001", "Q900011", "Q900099"], new AbortController().signal);
  expect(result.records).toHaveLength(2); expect(result.records[0]).toMatchObject({ roles: ["engineer"], employments: [{ companyName: "Fixture Company" }] });
  expect(result.records[1].domains).toEqual(["fixture-company.com"]); expect(result.skipped).toHaveLength(1);
  expect(JSON.stringify(result)).not.toContain("private@"); expect(JSON.stringify(result)).not.toContain("1980");
  expect(searchEntitySchema.safeParse({ ...person(), source: { ...person().source, sourceId: "Q900099" } }).success).toBe(false);
});
it("honours source rate-limit responses without returning partial records", async () => {
  const fetcher = (async () => new Response("limited", { status: 429, headers: { "Retry-After": "120" } })) as typeof fetch;
  await expect(new WikidataAdapter(fetcher).collect(["Q900001"], new AbortController().signal)).rejects.toMatchObject({ retryAfter: 120 });
});
it("keeps the backend gated, authenticated and separate from the existing finder", () => {
  const config = parseConfig({ APP_RELEASE_MODE: "public_beta", FEATURE_PEOPLE_SEARCH: "true" });
  expect(featureAvailable(config, "PEOPLE_SEARCH")).toBe(true); expect(featureAvailable(config, "EMAIL_FINDER")).toBe(false);
  expect(featureAvailable({ ...config, mode: "maintenance" }, "PEOPLE_SEARCH")).toBe(false);
  expect(() => searchIndex({ q: "Fixture" }, "person", { config, userId: "", signal: new AbortController().signal }, database())).toThrow("Log in");
});

it("does not shorten a long provider retry window into an automatic early retry", () => {
 const store = new SearchIndexStore(":memory:", () => now);
 try { const created = store.enqueue(["Q900001"]); const job = store.claim()!; store.fail(job, 7200); expect(store.job(created.id)?.state).toBe("failed"); expect(store.claim()).toBeUndefined(); }
 finally { store.close(); }
});
it("rejects out-of-batch adapter records atomically", () => {
 const store = new SearchIndexStore(":memory:", () => now);
 try { store.enqueue(["Q900001"]); const job = store.claim()!; expect(() => store.complete(job, [person("Q900002")], [])).toThrow("outside"); expect(store.search("person", query("Fixture")).total).toBe(0); }
 finally { store.close(); }
});
it("does not commit fetched records when indexing is paused", async () => {
 const path = database(), store = new SearchIndexStore(path); store.enqueue(["Q900001"]);
 try { await runIndexJob(path, new AbortController().signal, { id: "wikidata", collect: async () => ({ records: [person()], skipped: [] }) }, () => false); expect(store.search("person", query("Fixture")).total).toBe(0); }
 finally { store.close(); }
});

it("enforces standard release and production requirements for the new backend", () => {
 for(const mode of ["waitlist","private_beta","maintenance"]){ expect(featureAvailable(parseConfig({APP_RELEASE_MODE:mode,FEATURE_AUTH:"true",FEATURE_PEOPLE_SEARCH:"true"}),"PEOPLE_SEARCH")).toBe(false); }
 expect(featureAvailable(parseConfig({NODE_ENV:"production",APP_RELEASE_MODE:"public",FEATURE_PEOPLE_SEARCH:"true"}),"PEOPLE_SEARCH")).toBe(false);
 expect(featureAvailable(parseConfig({NODE_ENV:"production",APP_RELEASE_MODE:"public",FEATURE_PEOPLE_SEARCH:"true",APP_ORIGIN:"https://knockmail.example",PRIVACY_CONTACT_EMAIL:"privacy@example.com"}),"PEOPLE_SEARCH")).toBe(true);
});

it("applies a source cooldown to other jobs without consuming their attempts", () => {
 let clock = now; const store = new SearchIndexStore(":memory:", () => clock);
 try { const first = store.enqueue(["Q900001"]); store.deferSource(120); expect(store.claim()).toBeUndefined(); expect(store.job(first.id)?.attempts).toBe(0); clock += 121000; expect(store.claim()?.id).toBe(first.id); }
 finally { store.close(); }
});
