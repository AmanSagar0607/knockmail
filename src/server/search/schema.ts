import { z } from "zod";

export const wikidataId = z.string().regex(/^Q[1-9]\d{0,11}$/);
export const entityId = z.string().regex(/^wikidata:Q[1-9]\d{0,11}$/);
const text = (max: number) => z.string().trim().min(1).max(max);
export const searchEntitySchema = z.object({
  id: entityId,
  kind: z.enum(["person", "company"]),
  name: text(250),
  headline: z.string().max(500),
  roles: z.array(text(150)).max(10),
  domains: z.array(z.string().max(253)).max(3),
  employments: z.array(z.object({
    companyId: entityId, companyName: text(250),
    start: z.string().max(50).optional(), end: z.string().max(50).optional(),
    status: z.literal("reported_unverified"),
  }).strict()).max(10),
  source: z.object({
    provider: z.literal("wikidata"), sourceId: wikidataId,
    url: z.url().startsWith("https://www.wikidata.org/wiki/Q"),
    license: z.literal("CC0-1.0"), observedAt: z.iso.datetime(),
    modifiedAt: z.iso.datetime().optional(), method: z.literal("wikidata-statements-v1"),
  }).strict(),
  provenance: z.record(z.string(), z.array(z.url()).max(10)),
  limitations: z.array(z.string().max(300)).max(8),
}).strict().refine(entity => entity.id === `wikidata:${entity.source.sourceId}` && entity.source.url === `https://www.wikidata.org/wiki/${entity.source.sourceId}`, "Source identity must match the canonical record.");
export type SearchEntity = z.infer<typeof searchEntitySchema>;
export const searchInputSchema = z.object({
  q: z.string().trim().min(2).max(200),
  role: z.string().trim().min(1).max(150).optional(),
  company: z.string().trim().min(1).max(250).optional(),
  domain: z.string().trim().toLowerCase().regex(/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/).max(253).optional(),
  limit: z.number().int().min(1).max(25).default(10),
  cursor: z.string().min(1).max(512).optional(),
}).strict();
export type SearchInput = z.infer<typeof searchInputSchema>;
export const ingestInputSchema = z.object({ ids: z.array(wikidataId).min(1).max(20) }).strict();
export interface SearchSourceAdapter {
  readonly id: "wikidata";
  collect(ids: string[], signal: AbortSignal): Promise<{ records: SearchEntity[]; skipped: { id: string; reason: string }[] }>;
}
export class SearchInputError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export function normalizeSearchText(value: string) { return value.normalize("NFKC").toLocaleLowerCase("en").trim(); }
export function keywordQuery(q: string) {
  if (/\b(?:AND|OR|NOT|NEAR)\b|[:*{}()]/u.test(q)) throw new SearchInputError("Use plain keywords. Boolean and advanced operators are not supported yet.");
  const tokens = normalizeSearchText(q).match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!tokens.length || tokens.length > 12 || tokens.some(token => token.length > 60)) throw new SearchInputError("Use up to twelve short search keywords.");
  return tokens.map(token => `"${token}"`).join(" AND ");
}
