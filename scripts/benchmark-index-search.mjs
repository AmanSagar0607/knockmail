import "./register-typescript.mjs";
const { SearchIndexStore } = await import("../src/server/search/store.ts");
const path = process.argv[2];
if (!path) throw new Error("Provide an isolated search database path.");
const store = new SearchIndexStore(path);
const cases = [["person", "George Washington"], ["person", "engineer"], ["person", "president"], ["company", "university"], ["company", "company"]];
try {
  const report = [];
  for (const [kind, q] of cases) {
    for (let i = 0; i < 5; i++) store.search(kind, { q, limit: 10 });
    const times = []; let total = 0;
    for (let i = 0; i < 30; i++) {
      const start = performance.now();
      const result = store.search(kind, { q, limit: 10 });
      times.push(performance.now() - start); total = result.total;
    }
    times.sort((a,b) => a-b);
    const p = n => Math.round(times[Math.ceil(times.length*n)-1]*100)/100;
    report.push({ kind, q, total, p50Ms:p(0.5), p95Ms:p(0.95), p99Ms:p(0.99) });
  }
  console.log(JSON.stringify(report, null, 2));
} finally { store.close(); }
