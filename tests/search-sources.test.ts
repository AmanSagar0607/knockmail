import { expect, it } from "vitest";
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importDump } from "../src/server/search/dump";
import { SearchIndexStore } from "../src/server/search/store";
import { webLeads } from "../src/server/search/truememory";

it("keeps untrusted web leads separate, unwraps DDG, and drops unsafe or duplicate links", () => {
  const hit = { title: "Fixture", snippet: "example" };
  expect(webLeads(["//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org", "https://example.org/#same", "javascript:alert(1)", "https://127.0.0.1", "https://me@example.org"].map(url => ({ ...hit, url }))))
    .toEqual([{ ...hit, url: "https://example.org/" }]);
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
