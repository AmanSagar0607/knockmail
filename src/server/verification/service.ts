import { DiscoveryStore } from "../discovery/store";
import { assertDiscoveryAllowed, retentionVersion } from "../discovery/policy";
import type { AppConfig } from "../config-schema";
import { featureAvailable } from "../config-schema";
import { HttpError } from "../http";
import { openWaitlist } from "../waitlist/store";
import { inspectSyntax, verificationSchema } from "./schema";
import { runVerification, type VerificationDependencies } from "./engine";

export class VerificationInputError extends HttpError {
  constructor(message: string, public field: string) { super(400, message); }
}
let active = 0;

export async function verifyProfessionalEmail(raw: unknown, context: {
  config: AppConfig; userId?: string; caller?: string; signal?: AbortSignal;
}, dependencies?: VerificationDependencies) {
  if (!featureAvailable(context.config, "EMAIL_VERIFIER")) throw new HttpError(404, "Email verification is unavailable on this instance.");
  if (!context.userId) throw new HttpError(401, "Log in to use email verification.");
  const parsed = verificationSchema.safeParse(raw);
  if (!parsed.success) throw new VerificationInputError(parsed.error.issues[0].message, String(parsed.error.issues[0].path[0] ?? "email"));
  const saveVersion = parsed.data.remember ? retentionVersion(context.config, context.userId) : undefined;
  const syntax = inspectSyntax(parsed.data.email);
  if (syntax.domain && context.config.discoveryBlockedDomains.some(blocked => syntax.domain === blocked || syntax.domain!.endsWith(`.${blocked}`))) {
    throw new HttpError(403, "Verification is unavailable for this domain.");
  }
  if (syntax.domain) assertDiscoveryAllowed(context.config, syntax.domain, undefined, syntax.email);
  if (parsed.data.remember && !context.config.discovery.persistence) throw new HttpError(400, "Saving verification data is disabled by this operator.");
  if (active >= 2) throw new HttpError(503, "Other verification checks are running. Please try again shortly.");
  const signal = AbortSignal.any([context.signal ?? new AbortController().signal, AbortSignal.timeout(20_000)]);
  if (signal.aborted) throw new HttpError(408, "The verification was canceled or timed out.");
  const store = openWaitlist(context.config.databasePath);
  try {
    store.consumeVerificationQuota(parsed.data.email, syntax.domain, context.userId, context.caller,
      parsed.data.mailboxCheck && (context.config.verification.smtpEnabled || context.config.verification.reacher.enabled));
  } finally { store.close(); }
  active++;
  try {
    const result = await runVerification(parsed.data.email, parsed.data.mailboxCheck, context.config.verification, signal, dependencies);
    if (signal.aborted) throw new HttpError(408, "The verification was canceled or timed out. No definitive mailbox conclusion was reached.");
    if (syntax.domain) assertDiscoveryAllowed(context.config, syntax.domain, undefined, syntax.email);
    if (parsed.data.remember) {
      const storage = new DiscoveryStore(context.config.databasePath);
      try { storage.saveVerification(context.userId, result, Math.min(context.config.discovery.retentionHours, parsed.data.retentionHours ?? context.config.discovery.retentionHours), saveVersion); }
      finally { storage.close(); }
    }
    return result;
  } finally { active--; }
}
