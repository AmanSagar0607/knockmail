import { DiscoveryStore } from "../discovery/store";

export async function paceDomain(host: string, delay: number, signal: AbortSignal) {
  signal.throwIfAborted();
  const store = new DiscoveryStore(process.env.WAITLIST_DB_PATH || "./data/knockmail.sqlite");
  let at: number;
  try { at = store.pace(host, delay); } finally { store.close(); }
  const wait = at - Date.now();
  if (wait <= 0) return;
  await new Promise<void>((resolve, reject) => {
    const abort = () => { clearTimeout(timer); signal.removeEventListener("abort", abort); reject(new Error("Canceled")); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, wait);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
  });
}
