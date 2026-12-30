import { ProviderRunner } from "../discovery/providers";
import type { AppConfig } from "../config-schema";
import { featureAvailable } from "../config-schema";
import { HttpError } from "../http";
import { openWaitlist } from "../waitlist/store";
import { DiscoveryStore } from "../discovery/store";
import { assertDiscoveryAllowed, filterSuppressed, retentionVersion } from "../discovery/policy";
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
  const saveVersion = parsed.data.remember ? retentionVersion(context.config, context.userId) : undefined;
  const { domain } = parsed.data;
  if (context.config.discoveryBlockedDomains.some(blocked => domain === blocked || domain.endsWith(`.${blocked}`))) {
    throw new HttpError(403, "Domain search is unavailable for this domain.");
  }
  assertDiscoveryAllowed(context.config, domain);
  if (parsed.data.remember && !context.config.discovery.persistence) throw new HttpError(400, "Saving discovery data is disabled by this operator.");
  if (active >= 2) throw new HttpError(503, "Other domain searches are running. Please try again shortly.");
  const signal = AbortSignal.any([context.signal ?? new AbortController().signal, AbortSignal.timeout(20_000)]);
  if (signal.aborted) throw new HttpError(408, "The search was canceled or timed out.");
  const store = openWaitlist(context.config.databasePath);
  try { store.consumeDomainSearchQuota(domain, context.userId, context.caller); }
  finally { store.close(); }
  active++;
  try {
    const result = await new ProviderRunner(signal).run("website", () => runDomainSearch(domain, signal, { crawl4ai: process.env.CRAWL4AI_ENABLED === "true", ...dependencies }));
    result.results = filterSuppressed(context.config, result.results, domain);
    result.status = result.results.length ? "found" : "not_found";
    if (parsed.data.remember) {
      const storage = new DiscoveryStore(context.config.databasePath);
      try { storage.saveContacts(context.userId, domain, result.results, Math.min(context.config.discovery.retentionHours, parsed.data.retentionHours ?? context.config.discovery.retentionHours), undefined, saveVersion); }
      finally { storage.close(); }
    }
    return result;
  }
  finally { active--; }
}
