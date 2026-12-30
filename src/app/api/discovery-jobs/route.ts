import { z } from "zod";
import { HttpError, jsonResponse, readJson } from "@/server/http";
import { discoveryWebContext } from "@/server/discovery/web-context";
import { discoverySchema } from "@/server/discovery/schema";
import { DiscoveryStore } from "@/server/discovery/store";
import { assertDiscoveryAllowed } from "@/server/discovery/policy";
import { cancelRunningJob, startDiscoveryWorker } from "@/server/discovery/jobs";
import { openWaitlist, RateLimitError } from "@/server/waitlist/store";

export async function POST(request: Request) {
  try {
    const context = await discoveryWebContext(request);
    if (!context.config.discovery.jobs) throw new HttpError(404, "Background discovery is disabled.");
    const parsed = z.object({ consent: z.literal(true), retentionHours: z.number().int().min(1).max(168), input: discoverySchema }).strict().safeParse(await readJson(request));
    if (!parsed.success || !parsed.data.input.domain) throw new HttpError(400, "Confirm the company domain and consent to temporary storage.");
    const input = parsed.data.input;
    if (context.config.discoveryBlockedDomains.some(value => input.domain === value || input.domain!.endsWith("." + value))) throw new HttpError(403, "Discovery is unavailable for this domain.");
    assertDiscoveryAllowed(context.config, input.domain!, input.fullName);
    const quota = openWaitlist(context.config.databasePath);
    try { quota.consumeDiscoveryJobQuota(context.userId); } finally { quota.close(); }
    const store = new DiscoveryStore(context.config.databasePath);
    try {
      const job = store.enqueue(context.userId, { ...input, remember: false }, Math.min(parsed.data.retentionHours, context.config.discovery.retentionHours));
      startDiscoveryWorker();
      return jsonResponse(job, job.duplicate ? 200 : 202);
    } finally { store.close(); }
  } catch (error) {
    if (error instanceof RateLimitError) return jsonResponse({ message: "Background search limit reached. Try again later." }, 429, { "Retry-After": String(error.retryAfter) });
    if (error instanceof HttpError) return jsonResponse({ message: error.message }, error.status);
    if (error instanceof Error && error.message === "job_capacity") return jsonResponse({ message: "Your background search limit was reached. Try again later." }, 429);
    return jsonResponse({ message: "The background search could not be queued." }, 503);
  }
}
export async function GET(request: Request) {
  try {
    const context = await discoveryWebContext(request, "ACCOUNT");
    const id = z.string().uuid().safeParse(new URL(request.url).searchParams.get("id"));
    if (!id.success) throw new HttpError(400, "Choose a saved search.");
    const store = new DiscoveryStore(context.config.databasePath);
    try {
      const job = store.job(context.userId, id.data);
      if (!job) throw new HttpError(404, "This search is unavailable or expired.");
      return jsonResponse(job);
    } finally { store.close(); }
  } catch (error) { return jsonResponse({ message: error instanceof HttpError ? error.message : "The search is unavailable." }, error instanceof HttpError ? error.status : 503); }
}
export async function DELETE(request: Request) {
  try {
    const context = await discoveryWebContext(request, "ACCOUNT");
    const input = z.object({ id: z.string().uuid() }).strict().safeParse(await readJson(request));
    if (!input.success) throw new HttpError(400, "Choose a background search.");
    const store = new DiscoveryStore(context.config.databasePath);
    try {
      if (!store.cancel(context.userId, input.data.id)) throw new HttpError(404, "No active search was found.");
      cancelRunningJob(input.data.id);
      return jsonResponse({ cancelled: true });
    } finally { store.close(); }
  } catch (error) { return jsonResponse({ message: error instanceof HttpError ? error.message : "The search could not be canceled." }, error instanceof HttpError ? error.status : 503); }
}
