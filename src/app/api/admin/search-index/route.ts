import { z } from "zod";
import { authorized } from "@/server/admin-auth";
import { featureAvailable } from "@/server/config-schema";
import { getRuntimeConfig } from "@/server/runtime-config";
import { HttpError, jsonResponse, readJson } from "@/server/http";
import { entityId, ingestInputSchema, SearchInputError } from "@/server/search/schema";
import { SearchIndexStore } from "@/server/search/store";
import { searchIndexPath } from "@/server/search/service";

async function handle(request: Request) {
  const config = getRuntimeConfig();
  if (!authorized(request, config.adminToken)) return jsonResponse({ message: "Unauthorized." }, 401);
  if (request.headers.has("origin") && request.headers.get("origin") !== config.origin) return jsonResponse({ message: "Origin is not allowed." }, 403);
  if (request.method === "POST" && !featureAvailable(config, "PEOPLE_SEARCH")) return jsonResponse({ message: "Indexed ingestion is unavailable in this release mode." }, 404);
  let store: SearchIndexStore | undefined;
  try {
    store = new SearchIndexStore(searchIndexPath(config));
    if (request.method === "GET") {
      const id = new URL(request.url).searchParams.get("job");
      if (id) { if (!z.uuid().safeParse(id).success) return jsonResponse({ message: "Invalid job ID." }, 400); const job = store.job(id); return job ? jsonResponse(job) : jsonResponse({ message: "Job not found." }, 404); }
      return jsonResponse(store.stats());
    }
    if (request.method === "POST") {
      const parsed = ingestInputSchema.safeParse(await readJson(request));
      if (!parsed.success) return jsonResponse({ message: "Provide one to twenty Wikidata Q IDs." }, 400);
      return jsonResponse({ ...store.enqueue(parsed.data.ids), state: "queued", workerRequired: true }, 202);
    }
    const parsed = z.discriminatedUnion("action", [z.object({ action: z.literal("suppress"), id: entityId }).strict(), z.object({ action: z.literal("cancel"), id: z.uuid() }).strict()]).safeParse(await readJson(request));
    if (!parsed.success) return jsonResponse({ message: "Provide a suppress entity ID or cancel job ID action." }, 400);
    return jsonResponse(parsed.data.action === "suppress" ? store.suppress(parsed.data.id) : store.cancel(parsed.data.id));
  } catch (error) {
    if (error instanceof SearchInputError || error instanceof HttpError) return jsonResponse({ message: error.message }, error.status);
    return jsonResponse({ message: "The search index operation could not be completed." }, 503);
  } finally { store?.close(); }
}
export const GET = handle;
export const POST = handle;
export const DELETE = handle;
