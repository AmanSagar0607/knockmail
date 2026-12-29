import { z } from "zod";
import { normalizeDomain } from "../discovery/schema";

export const domainSearchSchema = z.object({
  domain: z.string().trim().min(1, "Enter an official company domain.").max(300)
    .refine(value => normalizeDomain(value) !== null, "Enter a domain such as company.com, without a path or query.")
    .transform(value => normalizeDomain(value)!),
}).strict();
export type DomainSearchInput = z.infer<typeof domainSearchSchema>;
