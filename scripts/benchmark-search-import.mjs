import "./register-typescript.mjs";
const { SearchIndexStore } = await import("../src/server/search/store.ts");
const { importDump } = await import("../src/server/search/dump.ts");
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

for (const n of [1000, 10000]) {
  const dir = mkdtempSync(join(tmpdir(), "knockbench-"));
  const file = join(dir, "f.jsonl"), db = join(dir, "bench.sqlite");
  const store = new SearchIndexStore(db);
  try {
    writeFileSync(file, Array.from({ length: n }, (_, i) => JSON.stringify({
      id: "Q" + (i + 1), labels: { en: { value: "Fixture " + i } },
      claims: { P31: [{ mainsnak: { datavalue: { value: { id: "Q4830453" } } } }] },
    })).join("\n"));
    const start = performance.now();
    const result = await importDump(store, file, n, 5000000, new AbortController().signal);
    const importMs = performance.now() - start;
    const found = store.search("company", { q: "Fixture", limit: 10 }).total;
    if (found !== n || result.indexed !== n) throw new Error("Synthetic count mismatch");
    console.log({ syntheticCompanies: n, importMs, found });
  } finally {
    store.close();
    unlinkSync(db);
    unlinkSync(file);
    rmdirSync(dir);
  }
}
