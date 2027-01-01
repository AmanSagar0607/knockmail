import { expect, it } from "vitest";
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importDump } from "../src/server/search/dump";
import { SearchIndexStore } from "../src/server/search/store";
import { webLeads } from "../src/server/search/truememory";
import { professionalReferenceIds } from "../src/server/search/wikidata";

it("keeps untrusted web leads separate, unwraps DDG, and drops unsafe or duplicate links", () => {
  const hit = { title: "Fixture", snippet: "example" };
  expect(webLeads(["//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org", "https://example.org/#same", "javascript:alert(1)", "https://127.0.0.1", "https://me@example.org"].map(url => ({ ...hit, url }))))
    .toEqual([{ ...hit, url: "https://example.org/" }]);
});

it("only resolves professional labels for human entities", () => {
  const claim = (id: string) => ({ mainsnak: { datavalue: { value: { id } } } });
  expect(professionalReferenceIds({ claims: { P31: [claim("Q5")], P106: [claim("Q81096")] } })).toEqual(["Q81096"]);
  expect(professionalReferenceIds({ claims: { P31: [claim("Q4830453")], P106: [claim("Q81096")] } })).toEqual([]);
});

it("resumes UTF-8 snapshots atomically and respects suppression, quotas and cancellation", async () => {
  const dir = mkdtempSync(join(tmpdir(), "km-dump-"));
  const file = join(dir, "slice.jsonl");
  const store = new SearchIndexStore(":memory:");
  const signal = new AbortController().signal;
  try {
    const row = (id: string) => JSON.stringify({ id, labels: { en: { value: "Café Fixture" } },
      claims: { P31: [{ mainsnak: { datavalue: { value: { id: "Q4830453" } } } }] } });
    writeFileSync(file, ["Q100", "Q100", "Q101", "Q102"].map(row).join("\r\n"));
    store.suppress("wikidata:Q101");
    await expect(importDump(store, file, 1, 10, signal)).rejects.toThrow(/budget/);
    await expect(importDump(store, file, 1, 5000, AbortSignal.abort())).rejects.toThrow();
    await expect(importDump(store, file, 1, 5000, signal, () => false)).rejects.toThrow(/paused/);
    expect(await importDump(store, file, 1, 5000, signal)).toMatchObject({ indexed: 1, complete: false });
    expect(await importDump(store, file, 4, 5000, signal)).toMatchObject({ indexed: 1, suppressed: 1, duplicates: 1, complete: true });
    expect((await importDump(store, file, 4, 5000, signal)).rows).toBe(0);
    expect(store.search("company", { q: "Cafe", limit: 10 }).total).toBe(2);
  } finally {
    store.close();
    unlinkSync(file);
    rmdirSync(dir);
  }
});

it("does not replace resolved professional labels with an unresolved snapshot projection", async () => {
  const dir = mkdtempSync(join(tmpdir(), "km-label-"));
  const file = join(dir, "slice.jsonl");
  const store = new SearchIndexStore(":memory:");
  try {
    const url = "https://www.wikidata.org/wiki/Q80";
    store.importRecords([{ id: "wikidata:Q80", kind: "person", name: "Example Person", headline: "engineer", roles: ["engineer"], domains: [], employments: [], source: { provider: "wikidata", sourceId: "Q80", url, license: "CC0-1.0", observedAt: new Date(Date.now() - 10000).toISOString(), method: "wikidata-statements-v1" }, provenance: { roles: [url + "#P106"] }, limitations: [] }]);
    const claim = (id: string) => ({ mainsnak: { datavalue: { value: { id } } } });
    writeFileSync(file, JSON.stringify({ id: "Q80", labels: { en: { value: "Example Person" } }, claims: { P31: [claim("Q5")], P106: [claim("Q81096")] } }));
    expect((await importDump(store, file, 10, 10000, new AbortController().signal)).skipped).toBe(1);
    expect(store.search("person", { q: "engineer", limit: 10 }).total).toBe(1);
  } finally { store.close(); unlinkSync(file); rmdirSync(dir); }
});

it("resolves labels from later rows and refreshes an existing person", async () => {
  const dir = mkdtempSync(join(tmpdir(), "km-resolve-")), file = join(dir, "slice.jsonl");
  const store = new SearchIndexStore(":memory:");
  try {
    const url = "https://www.wikidata.org/wiki/Q80";
    store.importRecords([{ id: "wikidata:Q80", kind: "person", name: "Previous Name", headline: "old role", roles: ["old role"], domains: [], employments: [], source: { provider: "wikidata", sourceId: "Q80", url, license: "CC0-1.0", observedAt: new Date(Date.now() - 10000).toISOString(), method: "wikidata-statements-v1" }, provenance: {}, limitations: [] }]);
    const claim = (id: string) => ({ mainsnak: { datavalue: { value: { id } } } });
    const person = { id: "Q80", labels: { en: { value: "Updated Person" } }, claims: { P31: [claim("Q5")], P106: [claim("Q81096")], P108: [claim("Q2283")] } };
    const role = { id: "Q81096", labels: { en: { value: "engineer" } } };
    const employer = { id: "Q2283", labels: { en: { value: "Example Company" } } };
    writeFileSync(file, [person, role, employer].map(row => JSON.stringify(row)).join("\n"));
    expect((await importDump(store, file, 10, 10000, new AbortController().signal)).indexed).toBe(1);
    expect(store.search("person", { q: "engineer", company: "Example Company", limit: 10 }).total).toBe(1);
    expect(store.search("person", { q: "old role", limit: 10 }).total).toBe(0);
  } finally { store.close(); unlinkSync(file); rmdirSync(dir); }
});

it("resolves labels across a snapshot larger than the former memory limit", async () => {
  const dir = mkdtempSync(join(tmpdir(), "km-large-label-")), file = join(dir, "slice.jsonl");
  const store = new SearchIndexStore(":memory:");
  try {
    const claim = (id: string) => ({ mainsnak: { datavalue: { value: { id } } } });
    const person = JSON.stringify({ id: "Q80", labels: { en: { value: "Realistic Fixture" } }, claims: { P31: [claim("Q5")], P106: [claim("Q81096")] } });
    const filler = JSON.stringify({ id: "Q999", filler: "x".repeat(2000) });
    const role = JSON.stringify({ id: "Q81096", labels: { en: { value: "engineer" } } });
    writeFileSync(file, person + "\n" + (filler + "\n").repeat(8500) + role + "\n");
    const result = await importDump(store, file, 1, 20000, new AbortController().signal);
    expect(result.indexed).toBe(1);
    expect(store.search("person", { q: "engineer", limit: 10 }).total).toBe(1);
  } finally { store.close(); unlinkSync(file); rmdirSync(dir); }
});

it("reuses completed labels after closing the store and resuming an import", async () => {
  const dir = mkdtempSync(join(tmpdir(), "km-cache-")), file = join(dir, "slice.jsonl"), db = join(dir, "index.sqlite");
  const claim = (id: string) => ({ mainsnak: { datavalue: { value: { id } } } });
  const row = (id: string) => ({ id, labels: { en: { value: "Fixture " + id } }, claims: { P31: [claim("Q5")], P106: [claim("Q81096")] } });
  writeFileSync(file, [row("Q80"), row("Q81"), { id: "Q81096", labels: { en: { value: "engineer" } } }].map(value => JSON.stringify(value)).join("\n"));
  let store = new SearchIndexStore(db);
  try {
    expect((await importDump(store, file, 1, 10000, new AbortController().signal)).indexed).toBe(1);
    store.close();
    store = new SearchIndexStore(db);
    const commit = store.commitLabels.bind(store);
    store.commitLabels = () => { throw new Error("Labels should be reused"); };
    expect(await importDump(store, file, 10, 10000, new AbortController().signal)).toMatchObject({ indexed: 1, labelsReused: true, labelBytesScanned: 0 });
    store.commitLabels = commit;
    expect(store.search("person", { q: "engineer", limit: 10 }).total).toBe(2);
  } finally { store.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});

it("continues a partially built label index after cancellation", async () => {
  const dir = mkdtempSync(join(tmpdir(), "km-label-resume-")), file = join(dir, "slice.jsonl");
  const store = new SearchIndexStore(":memory:");
  try {
    const filler = Array.from({ length: 4500 }, (_, i) => JSON.stringify({ id: `Q${10000 + i}`, labels: { en: { value: `Fixture ${i}` } } }));
    writeFileSync(file, filler.join("\n"));
    const controller = new AbortController(), commit = store.commitLabels.bind(store);
    store.commitLabels = (...args) => { commit(...args); controller.abort(); };
    await expect(importDump(store, file, 1, 1000000, controller.signal)).rejects.toThrow();
    store.commitLabels = commit;
    const resumed = await importDump(store, file, 5000, 1000000, new AbortController().signal);
    expect(resumed.complete).toBe(true);
    expect(resumed.labelBytesScanned).toBeGreaterThan(0);
    expect(resumed.labelBytesScanned).toBeLessThan(Buffer.byteLength(filler.join("\n")));
  } finally { store.close(); unlinkSync(file); rmdirSync(dir); }
});
