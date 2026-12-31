import { DatabaseSync, type SQLInputValue, type StatementSync } from "node:sqlite";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { z } from "zod";
import { entityId, ingestInputSchema, keywordQuery, normalizeSearchText, searchEntitySchema, SearchInputError, type SearchEntity, type SearchInput } from "./schema";

const cursorSchema = z.object({ hash: z.string().length(64), generation: z.number().int().nonnegative(), rank: z.number().finite(), id: entityId }).strict();
export type IndexJob = { id: string; token: string; ids: string[]; attempts: number };
export class IndexRateLimitError extends Error { constructor(public retryAfter: number) { super("Indexed search limit reached."); } }

export class SearchIndexStore {
  private db: DatabaseSync;
  private labelLookup: StatementSync;
  private entityLookup: StatementSync;
  constructor(path: string, private now: () => number = Date.now) {
    if (path !== ":memory:") mkdirSync(dirname(resolve(path)), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(path, { timeout: 2000 });
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS search_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
      INSERT OR IGNORE INTO search_meta VALUES('generation','0');
      CREATE TABLE IF NOT EXISTS search_entities(id TEXT PRIMARY KEY,kind TEXT NOT NULL,name TEXT NOT NULL,document TEXT NOT NULL,observed INTEGER NOT NULL,expires INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS search_entity_kind ON search_entities(kind,expires);
      CREATE INDEX IF NOT EXISTS search_entity_expiry ON search_entities(expires);
      CREATE VIRTUAL TABLE IF NOT EXISTS search_fts USING fts5(entity_id UNINDEXED,name,headline,roles,companies,domains,tokenize='unicode61 remove_diacritics 2');
      CREATE TABLE IF NOT EXISTS search_suppressions(id TEXT PRIMARY KEY,created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS search_jobs(id TEXT PRIMARY KEY,fingerprint TEXT NOT NULL,input TEXT NOT NULL,state TEXT NOT NULL,token TEXT,lease INTEGER NOT NULL DEFAULT 0,attempts INTEGER NOT NULL DEFAULT 0,available INTEGER NOT NULL,created INTEGER NOT NULL,updated INTEGER NOT NULL,result TEXT,error TEXT);
      CREATE UNIQUE INDEX IF NOT EXISTS search_job_active ON search_jobs(fingerprint) WHERE state IN ('queued','running');
      CREATE INDEX IF NOT EXISTS search_job_queue ON search_jobs(state,available,lease);
      CREATE TABLE IF NOT EXISTS search_rate(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS search_source_pacing(source TEXT PRIMARY KEY,next_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS search_dump_label_progress(snapshot TEXT PRIMARY KEY, offset INTEGER NOT NULL, complete INTEGER NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS search_dump_labels(snapshot TEXT NOT NULL, id TEXT NOT NULL, label TEXT NOT NULL, PRIMARY KEY(snapshot,id));
    `);
    this.db.prepare("INSERT OR IGNORE INTO search_meta VALUES('salt',?)").run(randomBytes(32).toString("hex"));
    this.labelLookup = this.db.prepare("SELECT label FROM search_dump_labels WHERE snapshot=? AND id=?");
    this.entityLookup = this.db.prepare("SELECT 1 FROM search_entities WHERE id=?");
    this.sweep();
  }
  private sweep() {
    this.transaction(() => {
      const now = this.now();
      this.db.prepare("DELETE FROM search_fts WHERE entity_id IN (SELECT id FROM search_entities WHERE expires<=?)").run(now);
      if (Number(this.db.prepare("DELETE FROM search_entities WHERE expires<=?").run(now).changes)) this.bump();
      this.db.prepare("DELETE FROM search_jobs WHERE state IN ('complete','failed','canceled') AND updated<?").run(now - 7 * 86_400_000);
      this.db.prepare("DELETE FROM search_rate WHERE expires<=?").run(now);
      this.db.prepare("DELETE FROM search_dump_labels WHERE snapshot IN (SELECT snapshot FROM search_dump_label_progress WHERE expires<=?)").run(now);
      this.db.prepare("DELETE FROM search_dump_label_progress WHERE expires<=?").run(now);
    });
  }
  close() { this.db.close(); }
  private transaction<T>(run: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try { const result = run(); this.db.exec("COMMIT"); return result; }
    catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }
  private generation() { return Number(this.db.prepare("SELECT value FROM search_meta WHERE key='generation'").get()!.value); }
  private bump() { this.db.exec("UPDATE search_meta SET value=CAST(value AS INTEGER)+1 WHERE key='generation'"); }
  reserveSearch(userId: string) {
    const salt = String(this.db.prepare("SELECT value FROM search_meta WHERE key='salt'").get()!.value);
    const owner = createHmac("sha256", salt).update(userId).digest("hex");
    this.transaction(() => {
      const now = this.now(); this.db.prepare("DELETE FROM search_rate WHERE expires<=?").run(now);
      for (const [key, maximum] of [[owner, 60], ["global", 600]] as const) {
        const row = this.db.prepare("SELECT count,expires FROM search_rate WHERE key=?").get(key) as { count: number; expires: number } | undefined;
        if (row && row.count >= maximum) throw new IndexRateLimitError(Math.max(1, Math.ceil((row.expires - now) / 1000)));
        this.db.prepare("INSERT INTO search_rate VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1").run(key, now + 60_000);
      }
    });
  }
  private upsert(records: SearchEntity[], insertOnly = false) {
    let indexed = 0, suppressed = 0;
    const suppressedLookup = this.db.prepare("SELECT 1 FROM search_suppressions WHERE id=?");
    const deleteFts = insertOnly ? undefined : this.db.prepare("DELETE FROM search_fts WHERE entity_id=?");
    const saveEntity = this.db.prepare("INSERT INTO search_entities VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,name=excluded.name,document=excluded.document,observed=excluded.observed,expires=excluded.expires");
    const saveFts = this.db.prepare("INSERT INTO search_fts(entity_id,name,headline,roles,companies,domains) VALUES(?,?,?,?,?,?)");
    for (const raw of records) {
      const entity = searchEntitySchema.parse(raw);
      if (suppressedLookup.get(entity.id)) { suppressed++; continue; }
      deleteFts?.run(entity.id);
      const observed = Date.parse(entity.source.observedAt);
      saveEntity
        .run(entity.id, entity.kind, entity.name, JSON.stringify(entity), observed, observed + 30 * 86_400_000);
      saveFts
        .run(entity.id, entity.name, entity.headline, entity.roles.join(" "), entity.employments.filter(item => !item.end).map(item => item.companyName).join(" "), entity.domains.join(" "));
      indexed++;
    }
    if (indexed) this.bump();
    return { indexed, suppressed };
  }
  checkpoint(key: string) {
    return Number(this.db.prepare("SELECT value FROM search_meta WHERE key=?").get("dump:"+key)?.value ?? 0);
  }
  hasEntity(id: string) { return !!this.entityLookup.get(id); }
  labelProgress(snapshot: string) {
    const row = this.db.prepare("SELECT offset, complete FROM search_dump_label_progress WHERE snapshot=?").get(snapshot);
    return { offset: Number(row?.offset ?? 0), complete: Number(row?.complete ?? 0) === 1 };
  }
  label(snapshot: string, id: string) {
    const row = this.labelLookup.get(snapshot, id);
    return typeof row?.label === "string" ? row.label : undefined;
  }
  commitLabels(snapshot: string, start: number, end: number, complete: boolean, labels: [string, string][], expires: number) {
    return this.transaction(() => {
      const progress = this.labelProgress(snapshot);
      if (progress.offset !== start || progress.complete) throw new Error("Concurrent label indexing detected.");
      const insert = this.db.prepare("INSERT OR REPLACE INTO search_dump_labels SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM search_suppressions WHERE id=?)");
      for (const [id, label] of labels) insert.run(snapshot, id, label, `wikidata:${id}`);
      this.db.prepare("INSERT INTO search_dump_label_progress VALUES(?,?,?,?) ON CONFLICT(snapshot) DO UPDATE SET offset=excluded.offset, complete=excluded.complete, expires=excluded.expires").run(snapshot, end, Number(complete), expires);
    });
  }
  commitDump(key: string, start: number, end: number, records: SearchEntity[]) {
    return this.transaction(() => {
      if (this.checkpoint(key) !== start) throw new Error("Concurrent import detected.");
      const exists = this.db.prepare("SELECT observed FROM search_entities WHERE id=?");
      const unique = [...new Map(records.map(item => [item.id, item])).values()];
      const fresh: SearchEntity[] = [], updates: SearchEntity[] = [];
      for (const item of unique) {
        const previous = exists.get(item.id);
        if (!previous) fresh.push(item);
        else if (Date.parse(item.source.observedAt) > Number(previous.observed)) updates.push(item);
      }
      const inserted = this.upsert(fresh, true), updated = this.upsert(updates);
      this.db.prepare("INSERT OR REPLACE INTO search_meta VALUES(?,?)").run("dump:"+key, String(end));
      return { indexed: inserted.indexed + updated.indexed, suppressed: inserted.suppressed + updated.suppressed,
        duplicates: records.length - fresh.length - updates.length };
    });
  }
  importRecords(records: SearchEntity[]) { return this.transaction(() => this.upsert(records)); }
  suppress(id: string) {
    entityId.parse(id);
    return this.transaction(() => {
      this.db.prepare("INSERT OR IGNORE INTO search_suppressions VALUES(?,?)").run(id, this.now());
      this.db.prepare("DELETE FROM search_dump_labels WHERE id=?").run(id.slice("wikidata:".length));
      this.db.prepare("DELETE FROM search_fts WHERE entity_id=?").run(id);
      const removed = Number(this.db.prepare("DELETE FROM search_entities WHERE id=?").run(id).changes);
      this.bump(); return { removed, suppressed: true };
    });
  }
  search(kind: "person" | "company", input: SearchInput) {
    const match = keywordQuery(input.q);
    const hash = createHash("sha256").update(JSON.stringify({ kind, match, role: input.role ?? null, company: input.company ?? null, domain: input.domain ?? null, limit: input.limit })).digest("hex");
    return this.transaction(() => {
      const generation = this.generation();
      let cursor: z.infer<typeof cursorSchema> | undefined;
      if (input.cursor) {
        try { cursor = cursorSchema.parse(JSON.parse(Buffer.from(input.cursor, "base64url").toString("utf8"))); }
        catch { throw new SearchInputError("Invalid search cursor."); }
        if (cursor.hash !== hash) throw new SearchInputError("The cursor belongs to a different search.");
        if (cursor.generation !== generation) throw new SearchInputError("The index changed. Start this search again.", 409);
      }
      const filters = ["search_fts MATCH ?", "e.kind=?", "e.expires>?", "NOT EXISTS(SELECT 1 FROM search_suppressions s WHERE s.id=e.id)"];
      const params: SQLInputValue[] = [match, kind, this.now()];
      if (input.role) { filters.push("EXISTS(SELECT 1 FROM json_each(e.document,'$.roles') r WHERE lower(r.value)=?)"); params.push(normalizeSearchText(input.role)); }
      if (input.company) { filters.push("EXISTS(SELECT 1 FROM json_each(e.document,'$.employments') j WHERE lower(json_extract(j.value,'$.companyName'))=? AND json_extract(j.value,'$.end') IS NULL)"); params.push(normalizeSearchText(input.company)); }
      if (input.domain) { filters.push("EXISTS(SELECT 1 FROM json_each(e.document,'$.domains') d WHERE d.value=?)"); params.push(input.domain); }
      const from = " FROM search_fts JOIN search_entities e ON e.id=search_fts.entity_id WHERE " + filters.join(" AND ");
      const total = Number(this.db.prepare("SELECT count(*) AS total" + from).get(...params)!.total);
      const rank = "bm25(search_fts,0,5,2,2,1,1)";
      const after = cursor ? ` AND (${rank}>? OR (${rank}=? AND e.id>?))` : "";
      const rows = this.db.prepare(`SELECT e.id,e.document,${rank} AS score${from}${after} ORDER BY score,e.id LIMIT ?`)
        .all(...params, ...(cursor ? [cursor.rank, cursor.rank, cursor.id] : []), input.limit + 1) as { id: string; document: string; score: number }[];
      const more = rows.length > input.limit, selected = rows.slice(0, input.limit), last = selected.at(-1);
      const nextCursor = more && last ? Buffer.from(JSON.stringify({ hash, generation, rank: last.score, id: last.id })).toString("base64url") : null;
      return { results: selected.map(row => JSON.parse(row.document) as SearchEntity), total, nextCursor, generation,
        limitations: ["Indexed Wikidata statements may be incomplete or outdated; observed time is not identity or employment verification.", "No personal contact details are included. Coverage is limited to records explicitly ingested by the operator."] };
    });
  }
  enqueue(ids: string[]) {
    ingestInputSchema.parse({ ids });
    const normalized = [...new Set(ids)].sort(), fingerprint = createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
    return this.transaction(() => {
      const existing = this.db.prepare("SELECT id FROM search_jobs WHERE fingerprint=? AND state IN ('queued','running')").get(fingerprint);
      if (existing) return { id: String(existing.id), deduplicated: true };
      if (Number(this.db.prepare("SELECT count(*) AS n FROM search_jobs WHERE state IN ('queued','running')").get()!.n) >= 50) throw new SearchInputError("The indexing queue is full.", 429);
      const id = randomUUID(), now = this.now();
      this.db.prepare("INSERT INTO search_jobs(id,fingerprint,input,state,available,created,updated) VALUES(?,?,?,'queued',?,?,?)").run(id, fingerprint, JSON.stringify(normalized), now, now, now);
      return { id, deduplicated: false };
    });
  }
  claim(): IndexJob | undefined {
    return this.transaction(() => {
      const now = this.now();
      const cooldown = this.db.prepare("SELECT next_at FROM search_source_pacing WHERE source='wikidata-cooldown'").get();
      if (Number(cooldown?.next_at ?? 0) > now) return;
      this.db.prepare("UPDATE search_jobs SET state='failed',token=NULL,error='Worker lease expired.',updated=? WHERE state='running' AND lease<=? AND attempts>=2").run(now, now);
      this.db.prepare("UPDATE search_jobs SET state='queued',token=NULL,available=?,updated=? WHERE state='running' AND lease<=? AND attempts<2").run(now, now, now);
      const row = this.db.prepare("SELECT id,input,attempts FROM search_jobs WHERE state='queued' AND available<=? ORDER BY created,id LIMIT 1").get(now) as { id: string; input: string; attempts: number } | undefined;
      if (!row) return;
      const token = randomUUID();
      this.db.prepare("UPDATE search_jobs SET state='running',token=?,lease=?,attempts=attempts+1,updated=? WHERE id=?").run(token, now + 90_000, now, row.id);
      return { id: row.id, ids: JSON.parse(row.input), token, attempts: row.attempts + 1 };
    });
  }
  complete(job: IndexJob, records: SearchEntity[], skipped: { id: string; reason: string }[]) {
    return this.transaction(() => {
      if (!this.db.prepare("SELECT 1 FROM search_jobs WHERE id=? AND state='running' AND token=? AND lease>?").get(job.id, job.token, this.now())) return false;
      if (records.length > job.ids.length || records.some(record => !job.ids.includes(record.source.sourceId)) || new Set(records.map(record => record.id)).size !== records.length) throw new SearchInputError("The source returned records outside the requested batch.");
      const counts = this.upsert(records);
      this.db.prepare("UPDATE search_jobs SET state='complete',token=NULL,result=?,updated=?,input='[]' WHERE id=?").run(JSON.stringify({ ...counts, skipped }), this.now(), job.id);
      return true;
    });
  }
  fail(job: IndexJob, retryAfter = 60, code = "source_unavailable") {
    const now = this.now();
    this.db.prepare("UPDATE search_jobs SET state=?,token=NULL,available=?,updated=?,error=? WHERE id=? AND state='running' AND token=?")
      .run(job.attempts < 2 && retryAfter <= 3600 ? "queued" : "failed", now + Math.min(3600, Math.max(60, retryAfter)) * 1000, now, /^(source_(http_\d{3}|[a-z_]+)|index_validation|index_paused)$/.test(code) ? code : "source_unavailable", job.id, job.token);
  }
  cancel(id: string) { return { canceled: Number(this.db.prepare("UPDATE search_jobs SET state='canceled',token=NULL,input='[]',updated=? WHERE id=? AND state IN ('queued','running')").run(this.now(), id).changes) > 0 }; }
  deferSource(seconds: number) {
    const until = Math.min(Number.MAX_SAFE_INTEGER, this.now() + Math.max(60, Number.isFinite(seconds) ? seconds : 60) * 1000);
    this.db.prepare("INSERT INTO search_source_pacing VALUES('wikidata-cooldown',?) ON CONFLICT(source) DO UPDATE SET next_at=max(next_at,excluded.next_at)").run(until);
  }
  reserveSource() {
    return this.transaction(() => {
      const now = this.now(), row = this.db.prepare("SELECT next_at FROM search_source_pacing WHERE source='wikidata'").get();
      const cooldown = this.db.prepare("SELECT next_at FROM search_source_pacing WHERE source='wikidata-cooldown'").get();
      const at = Math.max(now, Number(row?.next_at ?? 0), Number(cooldown?.next_at ?? 0));
      this.db.prepare("INSERT INTO search_source_pacing VALUES('wikidata',?) ON CONFLICT(source) DO UPDATE SET next_at=excluded.next_at").run(at + 1100);
      return at - now;
    });
  }
  job(id: string) {
    const row = this.db.prepare("SELECT id,state,attempts,available,created,updated,result,error FROM search_jobs WHERE id=?").get(id) as { id: string; state: string; attempts: number; available: number; created: number; updated: number; result: string | null; error: string | null } | undefined;
    return row ? { ...row, result: row.result ? JSON.parse(String(row.result)) : null } : null;
  }
  stats() {
    return { engine: "sqlite-fts5", sourceBlockedUntil: Number(this.db.prepare("SELECT next_at FROM search_source_pacing WHERE source='wikidata-cooldown'").get()?.next_at ?? 0), generation: this.generation(), counts: this.db.prepare("SELECT kind,count(*) AS count FROM search_entities WHERE expires>? GROUP BY kind").all(this.now()), jobs: this.db.prepare("SELECT state,count(*) AS count FROM search_jobs GROUP BY state").all(), source: "wikidata", license: "CC0-1.0" };
  }
}
