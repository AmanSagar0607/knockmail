import type { AppConfig } from "../config-schema";
import { featureAvailable } from "../config-schema";
import { HttpError } from "../http";
import { openWaitlist } from "../waitlist/store";
import { discoverySchema } from "./schema";
import { runDiscovery } from "./engine";
import { lookupCompanies } from "./companies";
import { searchSnippets } from "./hasdata";
import { searchTinyFish } from "./tinyfish";
import { z } from "zod";
import { exclusiveDiscovery } from "./inflight";
import { DiscoveryStore } from "./store";
import { assertDiscoveryAllowed, filterSuppressed, retentionVersion } from "./policy";

export class DiscoveryInputError extends HttpError {
  constructor(message: string, public field: string) { super(400, message); }
}
let active = 0;

// Every adapter must call this entrypoint so release policy and persistent quotas apply equally.
type Context = {
  config: AppConfig; userId?: string; caller?: string; signal?: AbortSignal;
};

const companyQuery = z.object({
  action: z.literal("companies"),
  companyName: z.string().trim().min(2).max(100).regex(/^[\p{L}\p{M}\p{N} &'’.,()+-]+$/u),
}).strict();

export async function findCompanies(raw: unknown, context: Context, request?: typeof fetch) {
  if (!featureAvailable(context.config, "COMPANY_SEARCH")) throw new HttpError(404, "Company search is unavailable.");
  if (!context.userId) throw new HttpError(401, "Log in to search companies.");
  const query = companyQuery.safeParse(raw);
  if (!query.success) throw new DiscoveryInputError("Enter a company name only.", "companyName");
  return withQuota(context, undefined, signal =>
    lookupCompanies(query.data.companyName, context.config.discoveryBlockedDomains, signal, request));
}

export async function findProfessionalEmail(raw: unknown, context: Context, dependencies?: Omit<NonNullable<Parameters<typeof runDiscovery>[2]>, "snippets" | "tinyFish"> & { hasDataFetch?: typeof fetch; tinyFishFetch?: typeof fetch }) {
  if (!featureAvailable(context.config, "EMAIL_FINDER")) throw new HttpError(404, "Email discovery is unavailable on this instance.");
  if (!context.userId) throw new HttpError(401, "Log in to use email discovery.");
  const parsed = discoverySchema.safeParse(raw);
  if (!parsed.success) throw new DiscoveryInputError(parsed.error.issues[0].message, String(parsed.error.issues[0].path[0] ?? "domain"));
  const saveVersion = parsed.data.remember ? retentionVersion(context.config, context.userId) : undefined;
  const { domain } = parsed.data;
  if (domain && context.config.discoveryBlockedDomains.some(blocked => domain === blocked || domain.endsWith(`.${blocked}`))) {
    throw new HttpError(403, "Discovery is unavailable for this domain.");
  }
  if (domain) assertDiscoveryAllowed(context.config, domain, parsed.data.fullName);
  if (parsed.data.remember && !context.config.discovery.persistence) throw new HttpError(400, "Saving discovery data is disabled by this operator.");
  const owner = context.userId;
  return exclusiveDiscovery(owner, parsed.data, async () => {
    const result = await withQuota(context, domain, signal => runDiscovery(parsed.data, signal, {
      providerConcurrency: context.config.discovery.providerConcurrency,
      crawl4ai: process.env.CRAWL4AI_ENABLED === "true",
      ...dependencies,
      tinyFish: async (name, target) => {
        const key = process.env.TINYFISH_API_KEY?.trim();
        if (!key) return { checked: 0, matches: [], issue: "TinyFish is not configured." };
        return searchTinyFish(name, target, signal, key, dependencies?.tinyFishFetch, () => {
          const store = openWaitlist(context.config.databasePath);
          try { return store.reserveTinyFish(); }
          finally { store.close(); }
        });
      },
      snippets: async (name, target) => {
        const key = process.env.HASDATA_API_KEY?.trim();
        if (!key) return { checked: 0, matches: [], issue: "HasData is not configured." };
        const store = openWaitlist(context.config.databasePath);
        try {
          if (!store.reserveHasData()) return { checked: 0, matches: [], issue: "The shared daily HasData limit was reached." };
        } finally { store.close(); }
        return searchSnippets(name, target, signal, key, dependencies?.hasDataFetch);
      },
    }));
    if (domain) {
      result.results = filterSuppressed(context.config, result.results, domain, parsed.data.fullName);
      if (!result.results.length && result.status === "found") result.status = "not_found";
      if (parsed.data.remember) {
        const storage = new DiscoveryStore(context.config.databasePath);
        try { storage.saveContacts(owner, domain, result.results, Math.min(context.config.discovery.retentionHours, parsed.data.retentionHours ?? context.config.discovery.retentionHours), parsed.data.fullName, saveVersion); }
        finally { storage.close(); }
        result.limitations.push("You opted to keep these results for the configured retention period. Delete saved data from your account at any time.");
      }
    }
    return result;
  });
}

async function withQuota<T>(context: Context, domain: string | undefined, run: (signal: AbortSignal) => Promise<T>) {
  if (active >= 2) throw new HttpError(503, "Other searches are running. Please try again shortly.");
  const signal = AbortSignal.any([context.signal ?? new AbortController().signal, AbortSignal.timeout(35_000)]);
  signal.throwIfAborted();
  const store = openWaitlist(context.config.databasePath);
  try { store.consumeDiscoveryQuota(domain, context.userId, Date.now(), context.caller); }
  finally { store.close(); }
  active++;
  try { const value = await run(signal); if (signal.aborted) throw new HttpError(408, "The search was canceled or timed out."); return value; }
  finally { active--; }
}
