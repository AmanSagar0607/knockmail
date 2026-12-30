import { discoveryWebContext } from "@/server/discovery/web-context";
import { cancelRunningJob } from "@/server/discovery/jobs";
import { DiscoveryStore } from "@/server/discovery/store";
import { HttpError, jsonResponse } from "@/server/http";

export async function GET(request: Request) {
  try {
    const context = await discoveryWebContext(request, "ACCOUNT");
    const store = new DiscoveryStore(context.config.databasePath);
    try { return jsonResponse(store.list(context.userId)); } finally { store.close(); }
  } catch (error) { return jsonResponse({ message: error instanceof HttpError ? error.message : "Saved data is unavailable." }, error instanceof HttpError ? error.status : 503); }
}
export async function DELETE(request: Request) {
  try {
    const context = await discoveryWebContext(request, "ACCOUNT");
    const store = new DiscoveryStore(context.config.databasePath);
    try { for (const job of store.list(context.userId).jobs) cancelRunningJob(job.id); store.erase(context.userId); return jsonResponse({ deleted: true }); } finally { store.close(); }
  } catch (error) { return jsonResponse({ message: error instanceof HttpError ? error.message : "Saved data could not be deleted." }, error instanceof HttpError ? error.status : 503); }
}
