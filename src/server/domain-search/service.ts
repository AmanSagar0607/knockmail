import type { AppConfig } from "../config-schema";
import { featureAvailable } from "../config-schema";
import { HttpError } from "../http";
import { openWaitlist } from "../waitlist/store";
import { domainSearchSchema } from "./schema";
import { runDomainSearch, type DomainSearchDependencies } from "./engine";

export class DomainSearchInputError extends HttpError {
  constructor(message: string, public field: string) { super(400, message); }
}
let active = 0;

export async function searchDomain(raw: unknown, context: {
  config: AppConfig; userId?: string; caller?: string; signal?: AbortSignal;
}, dependencies?: DomainSearchDependencies) {
  if (!featureAvailable(context.config, "DOMAIN_SEARCH")) throw new HttpError(404, "Domain search is unavailable on this instance.");
  if (!context.userId) throw new HttpError(401, "Log in to use domain search.");
  const parsed = domainSearchSchema.safeParse(raw);
  if (!parsed.success) throw new DomainSearchInputError(parsed.error.issues[0].message, String(parsed.error.issues[0].path[0] ?? "domain"));
  const { domain } = parsed.data;
  if (context.config.discoveryBlockedDomains.some(blocked => domain === blocked || domain.endsWith(`.${blocked}`))) {
    throw new HttpError(403, "Domain search is unavailable for this domain.");
  }
  if (active >= 2) throw new HttpError(503, "Other domain searches are running. Please try again shortly.");
  const signal = AbortSignal.any([context.signal ?? new AbortController().signal, AbortSignal.timeout(20_000)]);
  if (signal.aborted) throw new HttpError(408, "The search was canceled or timed out.");
  const store = openWaitlist(context.config.databasePath);
  try { store.consumeDomainSearchQuota(domain, context.userId, context.caller); }
  finally { store.close(); }
  active++;
  try { return await runDomainSearch(domain, signal, { crawl4ai: process.env.CRAWL4AI_ENABLED === "true", ...dependencies }); }
  finally { active--; }
}
