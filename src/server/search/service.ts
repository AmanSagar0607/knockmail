import type { AppConfig } from "../config-schema";
import { featureAvailable } from "../config-schema";
import { HttpError } from "../http";
import { searchInputSchema, SearchInputError } from "./schema";
import { SearchIndexStore } from "./store";

export function searchIndexPath(config: Pick<AppConfig, "databasePath">) {
  const explicit = process.env.SEARCH_INDEX_DB_PATH?.trim();
  if (explicit) return explicit;
  if (config.databasePath === ":memory:") throw new Error("Set SEARCH_INDEX_DB_PATH for an in-memory auth database.");
  return config.databasePath + ".search.sqlite";
}
export function searchIndex(raw: unknown, kind: "person" | "company", context: { config: AppConfig; userId: string; signal: AbortSignal }, path = searchIndexPath(context.config)) {
  if (!featureAvailable(context.config, "PEOPLE_SEARCH")) throw new HttpError(404, "Indexed search is unavailable on this instance.");
  if (!context.userId) throw new HttpError(401, "Log in to use indexed search.");
  const parsed = searchInputSchema.safeParse(raw);
  if (!parsed.success) throw new SearchInputError("Provide plain search keywords and supported role, company or domain filters.");
  context.signal.throwIfAborted();
  const started = performance.now(), store = new SearchIndexStore(path);
  try {
    store.reserveSearch(context.userId);
    const result = store.search(kind, parsed.data);
    return { kind, query: parsed.data.q, ...result, timing: { indexServiceMs: Math.round((performance.now() - started) * 100) / 100 }, source: "local_index", coverage: "operator_ingested_records_only" };
  } finally { store.close(); }
}
