import { z } from "zod";
import type { CompanyLookup } from "@/lib/discovery";
import { normalizeDomain } from "./schema";

// Direct instance-of statements only. Exclude people, products and ambiguous entities.
const organizations = new Set(["Q4830453", "Q783794", "Q6881511", "Q891723", "Q167037",
  "Q43229", "Q163740", "Q2085381", "Q1058914", "Q507619"]);
const search = z.object({ search: z.array(z.object({
  id: z.string().regex(/^Q[1-9]\d*$/), label: z.string().max(250), description: z.string().max(500).optional(),
})).max(5) });
const statement = z.object({
  rank: z.enum(["normal", "preferred"]),
  qualifiers: z.object({ P582: z.unknown().optional() }).optional(),
  mainsnak: z.object({ datavalue: z.object({ value: z.unknown() }) }),
});
const entities = z.object({ entities: z.record(z.string(), z.object({
  claims: z.object({ P31: z.array(z.unknown()).optional(), P856: z.array(z.unknown()).optional() }).optional(),
})) });
function current(values: unknown[] = []) {
  return values.flatMap(value => {
    const parsed = statement.safeParse(value);
    return parsed.success && !parsed.data.qualifiers?.P582 ? [parsed.data.mainsnak.datavalue.value] : [];
  });
}

export async function lookupCompanies(companyName: string, blocked: string[], parent: AbortSignal,
  request: typeof fetch = fetch): Promise<CompanyLookup> {
  const signal = AbortSignal.any([parent, AbortSignal.timeout(8000)]);
  async function read(params: Record<string, string>) {
    signal.throwIfAborted();
    const url = new URL("https://www.wikidata.org/w/api.php");
    url.search = new URLSearchParams({ ...params, format: "json" }).toString();
    const response = await request(url, { signal, redirect: "error", credentials: "omit", cache: "no-store",
      headers: { Accept: "application/json", "User-Agent": "KnockMail/0.1 (https://github.com/AmanSagar0607/knockmail)" } });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error("Wikidata unavailable");
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0, body = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if ((bytes += value.byteLength) > 4_000_000) throw new Error("Response too large");
        body += decoder.decode(value, { stream: true });
      }
      return JSON.parse(body + decoder.decode()) as unknown;
    } finally { await reader.cancel(); }
  }
  const hits = search.parse(await read({ action: "wbsearchentities", search: companyName, language: "en", limit: "5" })).search;
  const candidates: CompanyLookup["candidates"] = [];
  if (hits.length) {
    const records = entities.parse(await read({ action: "wbgetentities", ids: hits.map(hit => hit.id).join("|"), props: "claims" })).entities;
    for (const hit of hits) {
      const claims = records[hit.id]?.claims;
      if (!current(claims?.P31).some(item => organizations.has(z.object({ id: z.string() }).safeParse(item).data?.id ?? ""))) continue;
      for (const website of current(claims?.P856)) {
        if (typeof website !== "string" || !/^https?:\/\//i.test(website)) continue;
        let url: URL;
        try { url = new URL(website); } catch { continue; }
        if (url.username || url.password || url.port) continue;
        const domain = normalizeDomain(url.hostname);
        if (!domain || blocked.some(d => domain === d || domain.endsWith("." + d))) continue;
        if (!candidates.some(c => c.domain === domain)) candidates.push({
          name: hit.label, description: hit.description ?? "", domain, source: "https://www.wikidata.org/wiki/" + hit.id + "#P856",
        });
        break;
      }
    }
  }
  return { candidates, checkedAt: new Date().toISOString() };
}
