import { domainToASCII } from "node:url";
import { z } from "zod";
import { normalizeDomain } from "../discovery/schema";

export const verificationSchema = z.object({
  email: z.string().trim().min(1, "Enter an email address.").max(320, "Enter an address of at most 320 characters.")
    .refine(value => !/[\p{Cc}\p{Cf}]/u.test(value), "Control characters are not allowed in an email address."),
  mailboxCheck: z.boolean().optional().default(false),
  remember: z.boolean().optional(),
  retentionHours: z.number().int().min(1).max(168).optional(),
}).strict();
export type VerificationInput = z.infer<typeof verificationSchema>;

export function publicMailHostname(value: string): string | null {
  const hostname = domainToASCII(value.replace(/\.$/, "")).toLowerCase();
  if (!hostname || !normalizeDomain(hostname)) return null;
  return hostname;
}

export function inspectSyntax(value: string): {
  email: string; domain: string | null; status: "valid" | "invalid" | "unsupported"; detail: string;
} {
  const at = value.lastIndexOf("@");
  const local = value.slice(0, at);
  const originalDomain = value.slice(at + 1);
  if (at < 1 || !originalDomain || local.length > 64 || value.length > 254 || /\s/.test(originalDomain)) {
    return { email: value, domain: null, status: "invalid", detail: "The address does not have a supported email format." };
  }
  if (/[^\x00-\x7F]/.test(local) || /^".*"$/.test(local) || /^\[.*\]$/.test(originalDomain)) {
    return { email: value, domain: null, status: "unsupported", detail: "Internationalized local parts, quoted local parts and address literals are not supported by this verifier." };
  }
  const domain = domainToASCII(originalDomain).toLowerCase();
  const email = `${local}@${domain}`;
  const localValid = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i.test(local);
  const labels = domain.split(".");
  const domainValid = labels.length >= 2 && labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) && /[a-z]/.test(labels.at(-1)!);
  if (!domain || domain.length > 253 || Buffer.byteLength(email) > 254 || !localValid || !domainValid || /[\p{Cc}\p{Cf}]/u.test(value)) {
    return { email: value, domain: null, status: "invalid", detail: "The address does not have valid supported email syntax." };
  }
  return { email, domain, status: "valid", detail: "The address has valid email syntax. This does not establish that the mailbox exists." };
}
