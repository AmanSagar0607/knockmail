import { Configuration, MemoryStorageBackend, RequestQueue } from "@crawlee/core";

// A bounded ranked snapshot. No default/global Crawlee storage is opened.
export async function selectCrawlRequest(candidates: { url: string; depth: number }[]) {
  const memory = new MemoryStorageBackend();
  const queue = await RequestQueue.open(null, { storageBackend: memory,
    configuration: new Configuration({ persistStorage: false, purgeOnStart: false }) });
  try {
    for (const item of candidates.slice(0, 32)) {
      await queue.addRequest({ url: item.url, userData: { depth: item.depth } });
    }
    const request = await queue.fetchNextRequest<{ depth: number }>();
    if (!request) throw new Error("Empty crawl frontier");
    await queue.markRequestAsHandled(request);
    return { url: request.url, depth: request.userData.depth };
  } finally { await queue.drop(); }
}
