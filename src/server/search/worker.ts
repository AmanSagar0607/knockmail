import { ingestInputSchema, SearchInputError, type SearchSourceAdapter } from "./schema";
import { SearchIndexStore } from "./store";
import { pacedSourceWait, WikidataAdapter, WikidataSourceError } from "./wikidata";

export async function runIndexJob(path: string, parent: AbortSignal, source?: SearchSourceAdapter, allowed = () => true) {
  const store = new SearchIndexStore(path);
  try {
    const job = store.claim(); if (!job) return false;
    const controller = new AbortController();
    const signal = AbortSignal.any([parent, controller.signal, AbortSignal.timeout(30_000)]);
    const timer = setInterval(() => {
      try { if (!allowed() || store.job(job.id)?.state !== "running") controller.abort(); } catch { controller.abort(); }
    }, 1000);
    timer.unref();
    try {
      const { ids } = ingestInputSchema.parse({ ids: job.ids });
      const adapter = source ?? new WikidataAdapter(fetch, async active => pacedSourceWait(store.reserveSource(), active));
      if (adapter.id !== "wikidata") throw new SearchInputError("Source is not enabled.");
      const result = await adapter.collect(ids, signal);
      signal.throwIfAborted();
      if (!allowed()) throw new Error("Indexing paused.");
      store.complete(job, result.records, result.skipped);
    } catch (error) { if (error instanceof WikidataSourceError) store.deferSource(error.retryAfter); store.fail(job, error instanceof WikidataSourceError ? error.retryAfter : 60, error instanceof WikidataSourceError ? error.code : signal.aborted ? "source_canceled_or_timeout" : error instanceof SearchInputError ? "index_validation" : "source_network_or_parse"); }
    finally { clearInterval(timer); }
    return true;
  } finally { store.close(); }
}
