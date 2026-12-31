import { DatabaseSync } from "node:sqlite";
import { randomBytes, randomUUID, createHmac } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { DiscoveryResponse } from "@/lib/discovery";
import type { VerificationResult } from "@/lib/verification";
import { canonical } from "./extract";

export type SuppressionKind = "domain" | "email" | "person";
export type Progress = { provider: string; state: "queued" | "running" | "complete" | "unavailable"; checked?: number };
type JobRow = { id: string; owner: string; input: string; state: string; token: string | null; attempts: number; expires: number; result: string | null; partial: string; progress: string; error: string | null; created: number };
export type PartialContact = Pick<DiscoveryResponse["results"][number], "email" | "evidence">;

// No contact/search records are written without an explicit opt-in at the service boundary.
// Suppression/pacing keys are HMACs, not raw addresses, names or domains.
export class DiscoveryStore {
  private db: DatabaseSync;
  private salt: string;
  constructor(path: string, private now = Date.now) {
    if (path !== ":memory:") mkdirSync(dirname(resolve(path)), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(path, { timeout: 2000 });
    this.db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS discovery_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS discovery_suppressions(key TEXT PRIMARY KEY,kind TEXT NOT NULL,created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS discovery_companies(id TEXT PRIMARY KEY,owner TEXT NOT NULL,domain TEXT NOT NULL,expires INTEGER NOT NULL,UNIQUE(owner,domain));
      CREATE TABLE IF NOT EXISTS discovery_contacts(id TEXT PRIMARY KEY,owner TEXT NOT NULL,company TEXT NOT NULL REFERENCES discovery_companies(id) ON DELETE CASCADE,
        email TEXT NOT NULL,email_key TEXT NOT NULL,person_key TEXT,full_name TEXT,expires INTEGER NOT NULL,UNIQUE(owner,email_key));
      CREATE TABLE IF NOT EXISTS discovery_sources(id TEXT PRIMARY KEY,contact TEXT NOT NULL REFERENCES discovery_contacts(id) ON DELETE CASCADE,
        url TEXT NOT NULL,observed TEXT NOT NULL,evidence TEXT NOT NULL,UNIQUE(contact,url,evidence));
      CREATE TABLE IF NOT EXISTS discovery_verifications(id TEXT PRIMARY KEY,owner TEXT NOT NULL,email_key TEXT NOT NULL,result TEXT NOT NULL,expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS discovery_jobs(id TEXT PRIMARY KEY,owner TEXT NOT NULL,fingerprint TEXT NOT NULL,input TEXT NOT NULL,state TEXT NOT NULL,
        token TEXT,lease INTEGER NOT NULL DEFAULT 0,attempts INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,expires INTEGER NOT NULL,
        result TEXT,partial TEXT NOT NULL DEFAULT '[]',progress TEXT NOT NULL DEFAULT '[]',error TEXT);
      CREATE UNIQUE INDEX IF NOT EXISTS discovery_active_job ON discovery_jobs(owner,fingerprint) WHERE state IN ('queued','running');
      CREATE INDEX IF NOT EXISTS discovery_job_queue ON discovery_jobs(state,lease,expires);
      CREATE INDEX IF NOT EXISTS discovery_contact_owner ON discovery_contacts(owner,expires);
      CREATE INDEX IF NOT EXISTS discovery_contact_email ON discovery_contacts(email_key);
      CREATE INDEX IF NOT EXISTS discovery_verification_owner ON discovery_verifications(owner,expires);
      CREATE TABLE IF NOT EXISTS discovery_pacing(key TEXT PRIMARY KEY,next_at INTEGER NOT NULL,expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS discovery_owner_epochs(key TEXT PRIMARY KEY,version INTEGER NOT NULL);
    `);
    if (!this.db.prepare("PRAGMA table_info(discovery_jobs)").all().some(row => row.name === "partial")) {
      try { this.db.exec("ALTER TABLE discovery_jobs ADD COLUMN partial TEXT NOT NULL DEFAULT '[]'"); }
      catch (error) { if (!this.db.prepare("PRAGMA table_info(discovery_jobs)").all().some(row => row.name === "partial")) throw error; }
    }
    this.db.prepare("INSERT OR IGNORE INTO discovery_meta VALUES('salt',?)").run(randomBytes(32).toString("hex"));
    this.salt = (this.db.prepare("SELECT value FROM discovery_meta WHERE key='salt'").get() as { value: string }).value;
    this.sweep();
  }
  close() { this.db.close(); }
  ownerExists(owner: string) {
    const table = this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='user'").get();
    return !!table && !!this.db.prepare('SELECT 1 FROM "user" WHERE id=?').get(owner);
  }
  private hash(kind: string, value: string) { return createHmac("sha256", this.salt).update(kind + ":" + (kind === "owner" ? value.trim() : value.toLowerCase().trim())).digest("hex"); }
  private transaction<T>(run: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try { const value = run(); this.db.exec("COMMIT"); return value; }
    catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }
  sweep() {
    const now = this.now();
    for (const table of ["discovery_jobs", "discovery_verifications", "discovery_contacts", "discovery_companies", "discovery_pacing"])
      this.db.prepare(`DELETE FROM ${table} WHERE expires<=?`).run(now);
    this.db.prepare("UPDATE discovery_jobs SET state='failed',error='The worker could not complete this search.',input='{}',partial='[]',token=NULL WHERE state='running' AND lease<=? AND attempts>=2").run(now);
  }
  isSuppressed(kind: SuppressionKind, value: string) {
    if (kind === "domain") {
      const parts = value.toLowerCase().split(".");
      return parts.some((_, i) => i < parts.length - 1 && !!this.db.prepare("SELECT 1 FROM discovery_suppressions WHERE key=?").get(this.hash(kind, parts.slice(i).join("."))));
    }
    return !!this.db.prepare("SELECT 1 FROM discovery_suppressions WHERE key=?").get(this.hash(kind, value));
  }
  suppress(kind: SuppressionKind, value: string) {
    value = value.toLowerCase().trim();
    const key = this.hash(kind, value);
    this.transaction(() => {
      this.db.prepare("INSERT OR IGNORE INTO discovery_suppressions VALUES(?,?,?)").run(key, kind, this.now());
      if (kind === "email") {
        this.db.prepare("DELETE FROM discovery_contacts WHERE email_key=?").run(key);
        this.db.prepare("DELETE FROM discovery_verifications WHERE email_key=?").run(key);
      } else if (kind === "person") {
        const contacts = this.db.prepare("SELECT email_key FROM discovery_contacts WHERE person_key=?").all(key) as { email_key: string }[];
        for (const contact of contacts) {
          this.db.prepare("INSERT OR IGNORE INTO discovery_suppressions VALUES(?,'email',?)").run(contact.email_key, this.now());
          this.db.prepare("DELETE FROM discovery_verifications WHERE email_key=?").run(contact.email_key);
        }
        this.db.prepare("DELETE FROM discovery_contacts WHERE person_key=?").run(key);
      }
      else {
        this.db.prepare("DELETE FROM discovery_companies WHERE domain=? OR domain LIKE ?").run(value, "%." + value);
        this.db.prepare("DELETE FROM discovery_verifications WHERE json_extract(result,'$.domain')=? OR json_extract(result,'$.domain') LIKE ?").run(value, "%." + value);
      }
      // Remove only matching snapshots; do not erase unrelated users' searches.
      const jobs = this.db.prepare("SELECT id,input,result,partial FROM discovery_jobs LIMIT 5000").all() as { id: string; input: string; result: string | null; partial: string }[];
      for (const job of jobs) {
        const result = job.result ? JSON.parse(job.result) as DiscoveryResponse : undefined;
        const query = result?.query ?? JSON.parse(job.input);
        const matches = kind === "domain" ? query.domain === value || query.domain?.endsWith("." + value)
          : kind === "person" ? query.domain && this.hash("person", this.personKey(query.fullName ?? "", query.domain)) === key
          : [...(result?.results ?? []), ...JSON.parse(job.partial) as PartialContact[]].some(row => this.hash("email", row.email) === key);
        if (matches) this.db.prepare("DELETE FROM discovery_jobs WHERE id=?").run(job.id);
      }
    });
  }
  unsuppress(kind: SuppressionKind, value: string) { this.db.prepare("DELETE FROM discovery_suppressions WHERE key=?").run(this.hash(kind, value)); }
  personKey(name: string, domain: string) { return canonical(name) + "@" + domain.toLowerCase(); }
  ownerVersion(owner: string) { return (this.db.prepare("SELECT version FROM discovery_owner_epochs WHERE key=?").get(this.hash("owner", owner)) as { version: number } | undefined)?.version ?? 0; }
  pace(host: string, delay: number) {
    return this.transaction(() => {
      const now = this.now(), key = this.hash("pace", host);
      const row = this.db.prepare("SELECT next_at FROM discovery_pacing WHERE key=?").get(key) as { next_at: number } | undefined;
      const at = Math.max(now, row?.next_at ?? 0);
      this.db.prepare("INSERT INTO discovery_pacing VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET next_at=excluded.next_at,expires=excluded.expires")
        .run(key, at + Math.max(1000, Math.min(5000, delay)), at + 60_000);
      return at;
    });
  }
  saveContacts(owner: string, domain: string, results: Array<{ email: string; evidence: DiscoveryResponse["results"][number]["evidence"] }>, hours: number, fullName?: string, version?: number) {
    if (this.isSuppressed("domain", domain)) return;
    const person = fullName ? this.personKey(fullName, domain) : undefined;
    if (person && this.isSuppressed("person", person)) return;
    const expires = this.now() + Math.max(1, Math.min(168, hours)) * 3_600_000;
    this.transaction(() => {
      if (version !== undefined && this.ownerVersion(owner) !== version) return;
      if (this.isSuppressed("domain", domain) || (person && this.isSuppressed("person", person))) return;
      const id = randomUUID();
      this.db.prepare("INSERT INTO discovery_companies VALUES(?,?,?,?) ON CONFLICT(owner,domain) DO UPDATE SET expires=excluded.expires").run(id, owner, domain, expires);
      const company = (this.db.prepare("SELECT id FROM discovery_companies WHERE owner=? AND domain=?").get(owner, domain) as { id: string }).id;
      for (const result of results.slice(0, 100)) {
        if (this.isSuppressed("email", result.email)) continue;
        const emailKey = this.hash("email", result.email);
        this.db.prepare(`INSERT INTO discovery_contacts VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(owner,email_key) DO UPDATE SET
          expires=excluded.expires,full_name=excluded.full_name,person_key=excluded.person_key`).run(randomUUID(), owner, company, result.email, emailKey, person ? this.hash("person", person) : null, fullName ?? null, expires);
        const contact = (this.db.prepare("SELECT id FROM discovery_contacts WHERE owner=? AND email_key=?").get(owner, emailKey) as { id: string }).id;
        this.db.prepare("DELETE FROM discovery_sources WHERE contact=?").run(contact);
        for (const evidence of result.evidence.slice(0, 10)) this.db.prepare("INSERT OR IGNORE INTO discovery_sources VALUES(?,?,?,?,?)")
          .run(randomUUID(), contact, evidence.url, evidence.observedAt, JSON.stringify(evidence));
      }
    });
  }
  saveVerification(owner: string, result: VerificationResult, hours: number, version?: number) {
    this.transaction(() => {
      if ((version !== undefined && this.ownerVersion(owner) !== version) || this.isSuppressed("email", result.email) || (result.domain && this.isSuppressed("domain", result.domain))) return;
      const key = this.hash("email", result.email);
      this.db.prepare("DELETE FROM discovery_verifications WHERE owner=? AND email_key=?").run(owner, key);
      this.db.prepare("INSERT INTO discovery_verifications VALUES(?,?,?,?,?)").run(randomUUID(), owner, key, JSON.stringify(result), this.now() + Math.max(1, Math.min(168, hours)) * 3_600_000);
    });
  }
  list(owner: string) {
    this.sweep();
    const contacts = this.db.prepare(`SELECT c.id,c.email,c.full_name AS fullName,d.domain,c.expires FROM discovery_contacts c
      JOIN discovery_companies d ON c.company=d.id WHERE c.owner=? AND c.expires>? ORDER BY c.expires DESC LIMIT 100`).all(owner, this.now());
    const jobs = this.db.prepare("SELECT id,input,result,state,created,expires,progress,error FROM discovery_jobs WHERE owner=? AND expires>? ORDER BY created DESC LIMIT 30").all(owner, this.now()) as unknown as JobRow[];
    const verifications = this.db.prepare("SELECT id,result,expires FROM discovery_verifications WHERE owner=? AND expires>? ORDER BY expires DESC LIMIT 100").all(owner, this.now());
    return { contacts: contacts.map(contact => ({ ...contact, evidence: this.db.prepare("SELECT evidence FROM discovery_sources WHERE contact=? LIMIT 10").all(contact.id).map(row => JSON.parse(String(row.evidence))) })),
      jobs: jobs.map(({ input, result, ...row }) => ({ ...row, query: result ? JSON.parse(result).query : JSON.parse(input), progress: JSON.parse(row.progress) })),
      verifications: verifications.map(row => ({ ...row, result: JSON.parse(String(row.result)) })) };
  }
  erase(owner: string) {
    this.transaction(() => {
      this.db.prepare("INSERT INTO discovery_owner_epochs VALUES(?,1) ON CONFLICT(key) DO UPDATE SET version=version+1").run(this.hash("owner", owner));
      for (const table of ["discovery_jobs", "discovery_verifications", "discovery_contacts", "discovery_companies"])
        this.db.prepare(`DELETE FROM ${table} WHERE owner=?`).run(owner);
    });
  }
  enqueue(owner: string, input: unknown, hours: number) {
    this.sweep();
    const value = input as { fullName?: string; domain?: string; tinyFish?: boolean; hasData?: boolean; publicProfiles?: boolean; bluesky?: boolean; fast?: boolean };
    const serialized = JSON.stringify(input), fingerprint = this.hash("job:" + owner, JSON.stringify([
      canonical(value.fullName ?? ""), value.domain?.toLowerCase(), !!value.tinyFish, !!value.hasData, !!value.publicProfiles, !!value.bluesky, !!value.fast,
    ])), now = this.now();
    return this.transaction(() => {
      const existing = this.db.prepare("SELECT id FROM discovery_jobs WHERE owner=? AND fingerprint=? AND state IN ('queued','running') AND expires>?").get(owner, fingerprint, now) as { id: string } | undefined;
      if (existing) return { id: existing.id, duplicate: true };
      const count = (this.db.prepare("SELECT COUNT(*) AS n FROM discovery_jobs WHERE state IN ('queued','running')").get() as { n: number }).n;
      const userCount = (this.db.prepare("SELECT COUNT(*) AS n FROM discovery_jobs WHERE owner=? AND state IN ('queued','running')").get(owner) as { n: number }).n;
      const recent = (this.db.prepare("SELECT COUNT(*) AS n FROM discovery_jobs WHERE owner=? AND created>?").get(owner, now - 3_600_000) as { n: number }).n;
      if (count >= 20 || userCount >= 3 || recent >= 20) throw new Error("job_capacity");
      const id = randomUUID();
      this.db.prepare("INSERT INTO discovery_jobs(id,owner,fingerprint,input,state,created,expires) VALUES(?,?,?,?,'queued',?,?)")
        .run(id, owner, fingerprint, serialized, now, now + Math.max(1, Math.min(168, hours)) * 3_600_000);
      return { id, duplicate: false };
    });
  }
  claim() {
    this.sweep();
    return this.transaction(() => {
      const now = this.now();
      const row = this.db.prepare("SELECT * FROM discovery_jobs WHERE expires>? AND (state='queued' OR (state='running' AND lease<=? AND attempts<2)) ORDER BY created LIMIT 1").get(now, now) as JobRow | undefined;
      if (!row) return;
      const token = randomUUID();
      this.db.prepare("UPDATE discovery_jobs SET state='running',token=?,lease=?,attempts=attempts+1,partial='[]',progress='[]' WHERE id=?").run(token, now + 90_000, row.id);
      return { id: row.id, owner: row.owner, input: JSON.parse(row.input), token };
    });
  }
  heartbeat(id: string, token: string, progress?: Progress) {
    const row = this.db.prepare("SELECT progress FROM discovery_jobs WHERE id=? AND token=? AND state='running' AND expires>?").get(id, token, this.now()) as { progress: string } | undefined;
    if (!row) return false;
    const events: Progress[] = JSON.parse(row.progress);
    if (progress) events.push(progress);
    this.db.prepare("UPDATE discovery_jobs SET lease=?,progress=? WHERE id=? AND token=?").run(this.now() + 90_000, JSON.stringify(events.slice(-20)), id, token);
    return true;
  }
  updatePartial(id: string, token: string, contacts: PartialContact[]) {
    return this.transaction(() => {
      const row = this.db.prepare("SELECT input FROM discovery_jobs WHERE id=? AND token=? AND state='running' AND expires>?").get(id, token, this.now()) as { input: string } | undefined;
      if (!row) return false;
      const input = JSON.parse(row.input);
      if (this.isSuppressed("domain", input.domain) || this.isSuppressed("person", this.personKey(input.fullName, input.domain))) return false;
      const safe = contacts.filter(contact => !this.isSuppressed("email", contact.email)).slice(0, 5).map(contact => ({ ...contact, evidence: contact.evidence.slice(0, 10) }));
      return this.db.prepare("UPDATE discovery_jobs SET partial=? WHERE id=? AND token=?").run(JSON.stringify(safe), id, token).changes > 0;
    });
  }
  finish(id: string, token: string, result?: DiscoveryResponse) {
    return this.transaction(() => {
      if (result?.query.domain) {
        if (this.isSuppressed("domain", result.query.domain) || this.isSuppressed("person", this.personKey(result.query.fullName, result.query.domain))) result = undefined;
        else {
          result = { ...result, results: result.results.filter(row => !this.isSuppressed("email", row.email)) };
          if (!result.results.length) result.status = "not_found";
        }
      }
      return this.db.prepare("UPDATE discovery_jobs SET state=?,result=?,error=?,token=NULL,input='{}',partial='[]' WHERE id=? AND token=? AND state='running' AND expires>?")
        .run(result ? "completed" : "failed", result ? JSON.stringify(result) : null, result ? null : "The search could not be completed. Please retry from the finder.", id, token, this.now()).changes > 0;
    });
  }
  job(owner: string, id: string) {
    this.sweep();
    const row = this.db.prepare("SELECT * FROM discovery_jobs WHERE id=? AND owner=? AND expires>?").get(id, owner, this.now()) as JobRow | undefined;
    if (!row) return;
    return { id: row.id, state: row.state, expires: row.expires, attempts: row.attempts, partial: JSON.parse(row.partial) as PartialContact[], progress: JSON.parse(row.progress) as Progress[],
      result: row.result ? JSON.parse(row.result) as DiscoveryResponse : undefined, error: row.error };
  }
  cancel(owner: string, id: string) {
    return this.db.prepare("UPDATE discovery_jobs SET state='cancelled',input='{}',result=NULL,partial='[]',progress='[]',token=NULL WHERE id=? AND owner=? AND state IN ('queued','running','completed')")
      .run(id, owner).changes > 0;
  }
}
