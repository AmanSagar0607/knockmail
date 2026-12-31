import { z } from "zod";
import { reacherSettings } from "./verification/reacher";
import { discoveryOptions } from "./discovery/options";
import { normalizeDomain } from "./discovery/schema";
import { inspectSyntax, publicMailHostname } from "./verification/schema";

export const featureNames = [
  "WAITLIST", "EMAIL_FINDER", "EMAIL_VERIFIER", "DOMAIN_SEARCH", "COMPANY_SEARCH", "PEOPLE_SEARCH",
  "BULK_TOOLS", "PUBLIC_API", "AUTH", "WORKSPACE", "OUTREACH", "FEEDBACK", "MCP", "AGENT_CONTEXT",
] as const;
export type Feature = typeof featureNames[number];
const releaseModes = ["waitlist", "private_beta", "public_beta", "public", "maintenance"] as const;

export function parseConfig(env: Record<string, string | undefined>) {
  const mode = z.enum(releaseModes).parse(env.APP_RELEASE_MODE ?? "waitlist");
  const flags = Object.fromEntries(featureNames.map((name) => {
    const key = `FEATURE_${name}`;
    const raw = env[key] ?? (name === "WAITLIST" ? "true" : "false");
    if (raw !== "true" && raw !== "false") throw new Error(`${key} must be true or false`);
    return [name, raw === "true"];
  })) as Record<Feature, boolean>;
  if (mode === "private_beta" && !flags.AUTH) throw new Error("private_beta requires FEATURE_AUTH");
  if (flags.WORKSPACE && !flags.AUTH) throw new Error("FEATURE_WORKSPACE requires FEATURE_AUTH");

  const url = new URL(env.APP_ORIGIN ?? "http://localhost:3000");
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error("APP_ORIGIN must be an HTTP(S) origin without credentials, path, query or fragment");
  }
  const adminToken = env.ADMIN_EXPORT_TOKEN || undefined;
  if (adminToken && (adminToken.length < 32 || adminToken.length > 256 || /\s/.test(adminToken))) {
    throw new Error("ADMIN_EXPORT_TOKEN must contain 32 to 256 non-whitespace characters");
  }
  const ipHeader = env.TRUSTED_CLIENT_IP_HEADER || undefined;
  if (ipHeader && ipHeader !== "x-real-ip") throw new Error("TRUSTED_CLIENT_IP_HEADER must be empty or x-real-ip");
  const privacyContact = env.PRIVACY_CONTACT_EMAIL || undefined;
  if (privacyContact && !z.email().safeParse(privacyContact).success) throw new Error("PRIVACY_CONTACT_EMAIL must be an email address");
  const githubUrl = env.GITHUB_URL || undefined;
  const smtpEnabled = z.enum(["true", "false"]).parse(env.VERIFICATION_SMTP_ENABLED ?? "false") === "true";
  const requireTLS = z.enum(["true", "false"]).parse(env.VERIFICATION_SMTP_REQUIRE_TLS ?? "true") === "true";
  const rawHelo = env.VERIFICATION_SMTP_HELO?.trim() ?? "";
  const helo = publicMailHostname(rawHelo) ?? rawHelo;
  const sender = inspectSyntax(env.VERIFICATION_SMTP_FROM?.trim() ?? "");
  const from = sender.email;
  if (smtpEnabled && (!publicMailHostname(helo) || sender.status !== "valid" || !publicMailHostname(sender.domain ?? ""))) {
    throw new Error("SMTP verification requires a public VERIFICATION_SMTP_HELO hostname and a valid VERIFICATION_SMTP_FROM address controlled by the operator");
  }
  const discoveryBlockedDomains = (env.DISCOVERY_BLOCKED_DOMAINS ?? "").split(",").map(item => item.trim()).filter(Boolean).map(item => {
    const domain = normalizeDomain(item);
    if (!domain) throw new Error("DISCOVERY_BLOCKED_DOMAINS must contain comma-separated public domain names");
    return domain;
  });
  if (githubUrl) {
    const github = new URL(githubUrl);
    if (github.protocol !== "https:" || github.hostname !== "github.com" || github.username || github.password || github.port || !/^\/[\w.-]+\/[\w.-]+\/?$/.test(github.pathname) || github.search || github.hash) {
      throw new Error("GITHUB_URL must be an HTTPS GitHub repository URL");
    }
  }
  return {
    discovery: discoveryOptions(env),
    mode, flags, origin: url.origin, adminToken, ipHeader, privacyContact, githubUrl,
    production: env.NODE_ENV === "production", discoveryBlockedDomains,
    verification: { smtpEnabled, requireTLS, helo, from, reacher: reacherSettings(env) },
    databasePath: env.WAITLIST_DB_PATH || "./data/knockmail.sqlite",
  };
}
export type AppConfig = ReturnType<typeof parseConfig>;

// Explicit implementation registry: an environment flag cannot launch missing code.
export function featureAvailable(config: AppConfig, feature: Feature): boolean {
  if (config.mode === "maintenance" || !config.flags[feature]) return false;
  if (feature === "COMPANY_SEARCH") return featureAvailable(config, "EMAIL_FINDER");
  if (feature !== "WAITLIST" && feature !== "EMAIL_FINDER" && feature !== "EMAIL_VERIFIER" && feature !== "DOMAIN_SEARCH" && feature !== "PEOPLE_SEARCH") return false;
  if (config.production && (!config.privacyContact || !config.origin.startsWith("https://"))) return false;
  if (feature === "EMAIL_FINDER" || feature === "EMAIL_VERIFIER" || feature === "DOMAIN_SEARCH" || feature === "PEOPLE_SEARCH") return config.mode === "public" || config.mode === "public_beta";
  // No beta identity/admission provider exists yet. Fail closed.
  return config.mode === "waitlist";
}
