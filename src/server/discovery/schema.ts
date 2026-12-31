import { z } from "zod";
import { domainToASCII } from "node:url";
import { isIP } from "node:net";

export function normalizeDomain(value: string): string | null {
  try {
    const url = new URL(value.includes("://") ? value : `https://${value}`);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.pathname !== "/" || url.search || url.hash) return null;
    const domain = domainToASCII(url.hostname).toLowerCase().replace(/^www\./, "");
    if (!domain || domain.length > 253 || isIP(domain) || !domain.includes(".")) return null;
    if (!domain.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return null;
    if (!/[a-z]/.test(domain.split(".").at(-1)!) || /\.(?:localhost|local|internal|invalid|test|example|onion|home|lan|arpa)$/.test(domain)) return null;
    return domain;
  } catch { return null; }
}

export const discoverySchema = z.object({
  remember: z.boolean().optional(),
  retentionHours: z.number().int().min(1).max(168).optional(),
  fast: z.boolean().optional(),
  bluesky: z.boolean().optional(),
  publicProfiles: z.boolean().optional(),
  hasData: z.boolean().optional(),
  tinyFish: z.boolean().optional(),
  fullName: z.string().trim().min(2, "Enter a full name.").max(100).refine(value => !/[\p{Cc}\p{Cf}<>@]/u.test(value) && /\p{L}/u.test(value), "Enter a person's name."),
  domain: z.string().trim().max(300).optional().transform(value => value || undefined)
    .refine(value => !value || normalizeDomain(value) !== null, "Enter an official domain, such as company.com.").transform(value => value ? normalizeDomain(value)! : undefined),
  companyName: z.string().trim().min(2).max(100).refine(value => !/[\p{Cc}\p{Cf}<>]/u.test(value)).optional(),
}).strict().refine(value => value.domain || value.companyName, { path: ["domain"], message: "Enter a company domain or company name." });
export type DiscoveryInput = z.infer<typeof discoverySchema>;
