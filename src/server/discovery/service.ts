import type { AppConfig } from "../config-schema";
import { featureAvailable } from "../config-schema";
import { HttpError } from "../http";
import { openWaitlist } from "../waitlist/store";
import { discoverySchema } from "./schema";
import { runDiscovery } from "./engine";

export class DiscoveryInputError extends HttpError {
  constructor(message: string, public field: string) { super(400, message); }
}
let active = 0;

// Every adapter must call this entrypoint so release policy and persistent quotas apply equally.
export async function findProfessionalEmail(raw: unknown, context: {
  config: AppConfig; userId?: string; caller?: string; signal?: AbortSignal;
}, dependencies?: Parameters<typeof runDiscovery>[2]) {
  if (!featureAvailable(context.config, "EMAIL_FINDER")) throw new HttpError(404, "Email discovery is unavailable on this instance.");
  if (!context.userId) throw new HttpError(401, "Log in to use email discovery.");
  const parsed = discoverySchema.safeParse(raw);
  if (!parsed.success) throw new DiscoveryInputError(parsed.error.issues[0].message, String(parsed.error.issues[0].path[0] ?? "domain"));
  const { domain } = parsed.data;
  if (domain && context.config.discoveryBlockedDomains.some(blocked => domain === blocked || domain.endsWith(`.${blocked}`))) {
    throw new HttpError(403, "Discovery is unavailable for this domain.");
  }
  if (active >= 2) throw new HttpError(503, "Other searches are running. Please try again shortly.");
  const signal = AbortSignal.any([context.signal ?? new AbortController().signal, AbortSignal.timeout(20_000)]);
  signal.throwIfAborted();
  const store = openWaitlist(context.config.databasePath);
  try { store.consumeDiscoveryQuota(domain, context.userId, Date.now(), context.caller); }
  finally { store.close(); }
  active++;
  try { return await runDiscovery(parsed.data, signal, dependencies); }
  finally { active--; }
}
