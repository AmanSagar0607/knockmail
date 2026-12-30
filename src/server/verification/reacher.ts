import { z } from "zod";
import { normalizeDomain } from "../discovery/schema";

export type ReacherSettings = { enabled: boolean; url?: string; key?: string };
export type ReacherReport = { provider: "reacher"; status: "reported_accepted" | "reported_rejected" | "accept_all" | "unknown"; checkedAt: string; detail: string };

export function reacherSettings(env: Record<string, string | undefined>): ReacherSettings {
  const enabled = z.enum(["true", "false"]).parse(env.VERIFICATION_REACHER_ENABLED ?? "false") === "true";
  if (!enabled) return { enabled: false };
  const url = new URL(env.REACHER_URL ?? "");
  if (url.username || url.password || url.search || url.hash || !["/", "/v0/check_email"].includes(url.pathname) ||
    !(url.protocol === "https:" && !!normalizeDomain("https://" + url.hostname) || (url.protocol === "http:" && ["127.0.0.1", "[::1]"].includes(url.hostname))))
    throw new Error("REACHER_URL must be a fixed HTTPS service or loopback HTTP endpoint without credentials/query.");
  url.pathname = "/v0/check_email";
  return { enabled, url: url.href, key: env.REACHER_API_KEY?.trim() || undefined };
}
const responseSchema = z.object({ input: z.string().max(320), is_reachable: z.string().max(30), smtp: z.unknown() });
const smtpSchema = z.object({ can_connect_smtp: z.literal(true), is_catch_all: z.boolean(), is_deliverable: z.boolean(), is_disabled: z.boolean() });

// Only an operator-configured backend is contacted, never a caller-supplied URL.
// A self-hosted service may live on a private network; arbitrary website/MX traffic
// continues to use the separate public-address protection.
export async function checkWithReacher(email: string, options: ReacherSettings, parent: AbortSignal, request: typeof fetch = fetch): Promise<ReacherReport> {
  const report: ReacherReport = { provider: "reacher", status: "unknown", checkedAt: new Date().toISOString(), detail: "Reacher did not provide a conclusive mailbox report." };
  if (!options.enabled || !options.url) return report;
  try {
    const response = await request(options.url, { method: "POST", signal: AbortSignal.any([parent, AbortSignal.timeout(8000)]),
      credentials: "omit", redirect: "error", cache: "no-store", headers: { "Content-Type": "application/json", Accept: "application/json", ...(options.key ? { Authorization: options.key } : {}) },
      body: JSON.stringify({ to_email: email }),
    });
    if (!response.ok || !response.body) { await response.body?.cancel(); return report; }
    let data = "", size = 0; const reader = response.body.getReader(), decoder = new TextDecoder();
    try {
      while (true) { const { done, value } = await reader.read(); if (done) break; if ((size += value.byteLength) > 64_000) throw new Error("oversized"); data += decoder.decode(value, { stream: true }); }
    } finally { await reader.cancel(); }
    const parsed = responseSchema.parse(JSON.parse(data + decoder.decode()));
    if (parsed.input.toLowerCase() !== email.toLowerCase()) return report;
    const smtp = smtpSchema.safeParse(parsed.smtp);
    if (!smtp.success) return report;
    report.status = smtp.data.is_catch_all ? "accept_all" : smtp.data.is_deliverable && !smtp.data.is_disabled ? "reported_accepted"
      : parsed.is_reachable === "invalid" ? "reported_rejected" : "unknown";
    report.detail = ({ reported_accepted: "Reacher reports SMTP acceptance. This does not establish ownership or guaranteed delivery.",
      reported_rejected: "Reacher reports rejection. Its underlying diagnostic was not independently confirmed by KnockMail.",
      accept_all: "Reacher reports an accept-all domain; this mailbox remains unconfirmed.",
      unknown: "Reacher's result was inconclusive. No mailbox conclusion was promoted." } as const)[report.status];
    report.checkedAt = new Date().toISOString();
    return report;
  } catch { return report; }
}
