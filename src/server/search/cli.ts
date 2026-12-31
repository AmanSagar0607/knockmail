import { setTimeout as delay } from "node:timers/promises";
import { featureAvailable } from "../config-schema";
import { getRuntimeConfig } from "../runtime-config";
import { entityId, ingestInputSchema, searchInputSchema, SearchInputError } from "./schema";
import { SearchIndexStore } from "./store";
import { searchIndexPath } from "./service";
import { runIndexJob } from "./worker";

export async function main(args: string[]) {
  const [command, ...values] = args;
  const config = getRuntimeConfig(), path = searchIndexPath(config);
  if (!['enqueue', 'worker', 'status', 'search', 'suppress', 'cancel'].includes(command ?? "")) throw new SearchInputError("Use enqueue Q_ID... | worker [--once] | status [job_ID] | search person|company keywords | suppress wikidata:Q_ID | cancel job_ID");
  if (command === "enqueue" && !featureAvailable(config, "PEOPLE_SEARCH")) throw new SearchInputError("Enable FEATURE_PEOPLE_SEARCH in an eligible public/public_beta release first.");
  if (command === "worker") {
    const controller = new AbortController();
    const stop = () => controller.abort(); process.once("SIGINT", stop); process.once("SIGTERM", stop);
    try {
      do {
        if (featureAvailable(getRuntimeConfig(), "PEOPLE_SEARCH")) {
          const worked = await runIndexJob(path, controller.signal, undefined, () => featureAvailable(getRuntimeConfig(), "PEOPLE_SEARCH"));
          if (values.includes("--once")) { console.log(JSON.stringify({ workerAttemptedJob: worked })); break; }
        } else if (values.includes("--once")) throw new SearchInputError("Indexing is disabled by release policy.");
        await delay(1000, undefined, { signal: controller.signal });
      } while (!controller.signal.aborted);
    } catch (error) { if (!controller.signal.aborted) throw error; }
    finally { process.removeListener("SIGINT", stop); process.removeListener("SIGTERM", stop); }
    return;
  }
  const store = new SearchIndexStore(path);
  try {
    if (command === "enqueue") console.log(JSON.stringify(store.enqueue(ingestInputSchema.parse({ ids: values.flatMap(value => value.split(",")) }).ids)));
    if (command === "status") console.log(JSON.stringify(values[0] ? store.job(values[0]) : store.stats(), null, 2));
    if (command === "suppress") console.log(JSON.stringify(store.suppress(entityId.parse(values[0]))));
    if (command === "cancel") console.log(JSON.stringify(store.cancel(values[0] ?? "")));
    if (command === "search") {
      if (!['person', 'company'].includes(values[0])) throw new SearchInputError("Choose person or company.");
      const input = searchInputSchema.parse({ q: values.slice(1).join(" ") }), started = performance.now();
      const result = store.search(values[0] as "person" | "company", input);
      console.log(JSON.stringify({ ...result, timing: { indexMs: Math.round((performance.now() - started) * 100) / 100 } }, null, 2));
    }
  } finally { store.close(); }
}
