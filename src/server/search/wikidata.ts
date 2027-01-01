import { setTimeout as delay } from "node:timers/promises";
import { normalizeDomain } from "../discovery/schema";
import { searchEntitySchema, type SearchEntity, type SearchSourceAdapter } from "./schema";

// This projection deliberately excludes contact fields, birth/death dates, gender,
// nationality, residence, images, identifiers and arbitrary biographical text.
const organizationTypes = new Set(["Q4830453", "Q783794", "Q6881511", "Q891723", "Q167037", "Q43229", "Q163740", "Q2085381", "Q1058914", "Q507619"]);
type Claim = { rank?: string; mainsnak?: { datavalue?: { value?: unknown } }; qualifiers?: Record<string, { datavalue?: { value?: unknown } }[]> };
export type Entity = { id?: string; missing?: string; labels?: Record<string, { value?: string }>; modified?: string; claims?: Record<string, Claim[]> };
export class WikidataSourceError extends Error { constructor(public retryAfter = 60, public code = "source_unavailable") { super("Wikidata is unavailable."); } }
const usable = (entity: Entity, property: string) => (entity.claims?.[property] ?? []).filter(claim => claim.rank !== "deprecated" && claim.mainsnak?.datavalue);
function itemId(value: unknown) { return value && typeof value === "object" && "id" in value && /^Q[1-9]\d*$/.test(String(value.id)) ? String(value.id) : undefined; }
function ids(entity: Entity, property: string) { return usable(entity, property).flatMap(claim => { const id = itemId(claim.mainsnak?.datavalue?.value); return id ? [id] : []; }); }
export function professionalReferenceIds(entity: Entity) {
  if (!ids(entity, "P31").includes("Q5")) return [];
  return [...new Set([...ids(entity, "P106").slice(0, 10), ...ids(entity, "P108").slice(0, 10)])];
}
function qualifier(claim: Claim, property: string) {
  const value = claim.qualifiers?.[property]?.[0]?.datavalue?.value;
  return value && typeof value === "object" && "time" in value && typeof value.time === "string" ? value.time.slice(0, 50) : undefined;
}
function label(entity?: Entity) { const value = entity?.labels?.en?.value; return typeof value === "string" ? value.trim().slice(0, 250) : undefined; }

// Snapshot rows do not contain labels for referenced items. Do not replace a
// richer indexed person when any current professional reference is unresolved.
export function hasUnresolvedProfessionalLabels(entity: Entity, entities: Record<string, Entity> = {}) {
  return ids(entity, "P31").includes("Q5") && [...ids(entity, "P106").slice(0, 10), ...ids(entity, "P108").slice(0, 10)].some(id => !label(entities[id]));
}

export class WikidataAdapter implements SearchSourceAdapter {
  readonly id = "wikidata" as const;
  constructor(private request: typeof fetch = fetch, private beforeRequest: (signal: AbortSignal) => Promise<void> = async () => {}) {}
  private async read(ids: string[], props: string, parent: AbortSignal): Promise<Record<string, Entity>> {
    await this.beforeRequest(parent);
    const signal = AbortSignal.any([parent, AbortSignal.timeout(12_000)]);
    signal.throwIfAborted();
    const url = new URL("https://www.wikidata.org/w/api.php");
    url.search = new URLSearchParams({ action: "wbgetentities", ids: ids.join("|"), props, languages: "en", format: "json", maxlag: "5" }).toString();
    const response = await this.request(url, { signal, redirect: "error", credentials: "omit", cache: "no-store", headers: {
      Accept: "application/json", "User-Agent": "KnockMailIndex/0.1 (https://github.com/AmanSagar0607/knockmail)",
    } });
    if (!response.ok || !response.body || !response.headers.get("content-type")?.toLowerCase().includes("application/json")) {
      await response.body?.cancel();
      const raw = response.headers.get("retry-after") ?? "";
      const retry = /^\d+$/.test(raw) ? Number(raw) : Math.ceil((Date.parse(raw) - Date.now()) / 1000);
      throw new WikidataSourceError(Number.isFinite(retry) && retry > 0 ? retry : 60, response.ok ? "source_content_type" : `source_http_${response.status}`);
    }
    const reader = response.body.getReader(), decoder = new TextDecoder("utf-8", { fatal: true });
    let bytes = 0, text = "";
    try {
      while (true) {
        signal.throwIfAborted();
        const next = await reader.read(); if (next.done) break;
        bytes += next.value.byteLength;
        if (bytes > 4_000_000) throw new WikidataSourceError(60, "source_size_limit");
        text += decoder.decode(next.value, { stream: true });
      }
      const body = JSON.parse(text + decoder.decode());
      if (body.error || !body.entities || typeof body.entities !== "object" || Array.isArray(body.entities)) throw new WikidataSourceError(60, body.error?.code === "maxlag" ? "source_maxlag" : "source_invalid_response");
      return body.entities as Record<string, Entity>;
    } finally { await reader.cancel(); }
  }
  async collect(requested: string[], signal: AbortSignal) {
    const entities = await this.read(requested, "labels|claims", signal);
    const references = new Set<string>();
    for (const id of requested) {
      const entity = entities[id]; if (!entity) continue;
      for (const ref of [...ids(entity, "P106").slice(0, 10), ...ids(entity, "P108").slice(0, 10)]) if (!entities[ref]) references.add(ref);
    }
    const extra = [...references].sort().slice(0, 50);
    if (extra.length) {
      const labels = await this.read(extra, "labels", signal);
      for (const ref of extra) if (labels[ref]?.id === ref) entities[ref] = labels[ref];
    }
    return projectWikidata(requested, entities, signal, new Date().toISOString());
  }
}

export function projectWikidata(requested: string[], entities: Record<string, Entity>, signal: AbortSignal, observedAt: string) {
    const records: SearchEntity[] = [], skipped: { id: string; reason: string }[] = [];
    for (const id of requested) {
      signal.throwIfAborted();
      const entity = entities[id], name = label(entity);
      if (!entity || entity.id !== id || entity.missing !== undefined || !name) { skipped.push({ id, reason: "Missing entity or English name." }); continue; }
      const types = ids(entity, "P31"), human = types.includes("Q5");
      if (!human && !types.some(type => organizationTypes.has(type))) { skipped.push({ id, reason: "Not a directly supported person/company type." }); continue; }
      if (human && !usable(entity, "P106").length && !usable(entity, "P108").length) { skipped.push({ id, reason: "No explicit professional occupation or employer statement." }); continue; }
      const roles = human ? [...new Set(ids(entity, "P106").map(ref => label(entities[ref])?.slice(0, 150)).filter((value): value is string => !!value))].slice(0, 10) : [];
      const employments: SearchEntity["employments"] = [];
      if (human) for (const claim of usable(entity, "P108").slice(0, 10)) {
        const company = itemId(claim.mainsnak?.datavalue?.value), companyName = company ? label(entities[company]) : undefined;
        if (company && companyName) employments.push({ companyId: `wikidata:${company}`, companyName, start: qualifier(claim, "P580"), end: qualifier(claim, "P582"), status: "reported_unverified" });
      }
      const domains: string[] = [];
      if (!human) for (const claim of usable(entity, "P856")) {
        const value = claim.mainsnak?.datavalue?.value;
        if (typeof value !== "string" || qualifier(claim, "P582")) continue;
        try {
          const url = new URL(value);
          if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) continue;
          const domain = normalizeDomain(url.hostname);
          if (domain && !domains.includes(domain) && domains.length < 3) domains.push(domain);
        } catch { /* Unsupported website statements are not indexed. */ }
      }
      const sourceUrl = `https://www.wikidata.org/wiki/${id}`;
      const candidate = {
        id: `wikidata:${id}`, kind: human ? "person" : "company", name,
        headline: roles.join(", ").slice(0, 500), roles, domains, employments,
        source: { provider: "wikidata", sourceId: id, url: sourceUrl, license: "CC0-1.0", observedAt,
          modifiedAt: entity.modified && !Number.isNaN(Date.parse(entity.modified)) ? new Date(entity.modified).toISOString() : undefined,
          method: "wikidata-statements-v1" },
        provenance: { name: [sourceUrl], kind: [sourceUrl + "#P31"], ...(human ? { roles: [sourceUrl + "#P106"], employments: [sourceUrl + "#P108"] } : { domains: [sourceUrl + "#P856"] }) },
        limitations: ["Community-maintained statements; accuracy and completeness are not guaranteed.", "Employer statements are reported, not verified current employment. An absent end date is not proof of current employment.", "Collection time is not verification time. No personal contact details were extracted."]
      };
      const parsed = searchEntitySchema.safeParse(candidate);
      if (parsed.success) records.push(parsed.data); else skipped.push({ id, reason: "Source fields failed the canonical schema." });
    }
    return { records, skipped };
}
export async function pacedSourceWait(milliseconds: number, signal: AbortSignal) { if (milliseconds > 0) await delay(milliseconds, undefined, { signal }); }
