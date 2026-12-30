import { DiscoveryStore, type PartialContact } from "./store";
import { findProfessionalEmail } from "./service";
import { getRuntimeConfig } from "../runtime-config";
import { featureAvailable, type AppConfig } from "../config-schema";
import { assertDiscoveryAllowed } from "./policy";

const running = new Map<string, AbortController>();
export function cancelRunningJob(id: string) { running.get(id)?.abort(); }

export async function runNextDiscoveryJob(config: AppConfig, execute = findProfessionalEmail) {
  if (!config.discovery.jobs || !featureAvailable(config, "EMAIL_FINDER")) return false;
  const store = new DiscoveryStore(config.databasePath);
  const job = store.claim();
  if (!job) { store.close(); return false; }
  const controller = new AbortController();
  const partials = new Map<string, PartialContact>();
  running.set(job.id, controller);
  const timer = setInterval(() => {
    try {
      const current = getRuntimeConfig();
      if (!featureAvailable(current, "EMAIL_FINDER") || !current.discovery.jobs || !store.heartbeat(job.id, job.token)) controller.abort();
      if (job.input.domain) assertDiscoveryAllowed(current, job.input.domain, job.input.fullName);
    } catch { controller.abort(); }
  }, 2000);
  timer.unref();
  try {
    if (!store.ownerExists(job.owner)) throw new Error("Account unavailable");
    // The job snapshot itself retains the consented result. Do not make a second,
    // independently retained contact copy after cancellation/deletion.
    const result = await execute({ ...job.input, remember: false }, { config, userId: job.owner, signal: controller.signal }, {
      onProgress: event => { if (!store.heartbeat(job.id, job.token, event)) controller.abort(); },
      onPartial: contacts => {
        for (const contact of contacts) {
          if (!partials.has(contact.email) && partials.size < 5) partials.set(contact.email, structuredClone(contact));
          else if (partials.has(contact.email)) {
            const item = partials.get(contact.email)!;
            for (const source of contact.evidence) if (item.evidence.length < 10 && !item.evidence.some(row => row.url === source.url && row.provider === source.provider)) item.evidence.push({ ...source });
          }
        }
        if (!store.updatePartial(job.id, job.token, [...partials.values()])) controller.abort();
      },
    });
    if (controller.signal.aborted) store.finish(job.id, job.token);
    else store.finish(job.id, job.token, result);
  } catch { store.finish(job.id, job.token); }
  finally { clearInterval(timer); running.delete(job.id); store.close(); }
  return true;
}

type Worker = { timer: ReturnType<typeof setInterval>; busy: boolean };
const workerGlobal = globalThis as typeof globalThis & { knockmailDiscoveryWorker?: Worker };
export function startDiscoveryWorker() {
  if (workerGlobal.knockmailDiscoveryWorker || process.env.DISCOVERY_JOBS_ENABLED !== "true") return;
  const state: Worker = { busy: false, timer: undefined! };
  state.timer = setInterval(async () => {
    if (state.busy) return;
    state.busy = true;
    try { await runNextDiscoveryJob(getRuntimeConfig()); }
    catch { /* Never log persisted contact queries or source responses. A later tick can recover a lease. */ }
    finally { state.busy = false; }
  }, 1000);
  state.timer.unref();
  workerGlobal.knockmailDiscoveryWorker = state;
}
