import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createHmac, randomBytes } from "node:crypto";
import { PRIVACY_VERSION, type Signup } from "./schema";

export class RateLimitError extends Error {
  constructor(public retryAfter: number) { super("Too many requests"); }
}
export type ManagedReleaseMode = "waitlist" | "public" | "maintenance";
export class SettingsConflictError extends Error {}

export class WaitlistStore {
  private db: DatabaseSync;
  private salt: string;

  constructor(filename: string) {
    if (filename !== ":memory:") mkdirSync(dirname(resolve(filename)), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(filename, { timeout: 2000 });
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS waitlist (
        email TEXT PRIMARY KEY, created_at TEXT NOT NULL,
        privacy_version TEXT NOT NULL, referral_source TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS rate_limits (
        key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS rate_limits_expiry ON rate_limits(expires_at);
      CREATE TABLE IF NOT EXISTS site_settings (
        id INTEGER PRIMARY KEY CHECK(id = 1), release_mode TEXT NOT NULL,
        version INTEGER NOT NULL, updated_at TEXT NOT NULL
      );
    `);
    this.db.prepare("INSERT OR IGNORE INTO metadata VALUES ('rate_salt', ?)").run(randomBytes(32).toString("hex"));
    this.salt = (this.db.prepare("SELECT value FROM metadata WHERE key = 'rate_salt'").get() as { value: string }).value;
  }

  private key(value: string) { return createHmac("sha256", this.salt).update(value).digest("hex"); }

  consumeQuota(email: string, ip?: string, now = Date.now()) {
    const minute = 60_000, hour = 60 * minute, day = 24 * hour;
    const limits: [string, number, number][] = [
      ["global:minute", 60, minute], ["global:day", 500, day],
      [this.key(`email:${email}`), 3, day],
    ];
    if (ip) limits.push([this.key(`ip:${ip}`), 5, hour]);
    this.consumeLimits(limits, now);
  }

  consumeDiscoveryQuota(domain: string | undefined, caller?: string, now = Date.now(), ip?: string) {
    const minute = 60_000, hour = 60 * minute, day = 24 * hour;
    const limits: [string, number, number][] = [
      ["discovery:global:minute", 12, minute], ["discovery:global:day", 200, day],
      [this.key(`discovery:caller:${caller ?? "anonymous"}`), 20, hour],
    ];
    if (domain) limits.push([this.key(`discovery:domain:${domain}`), 6, hour]);
    if (ip) limits.push([this.key(`discovery:ip:${ip}`), 20, hour]);
    this.consumeLimits(limits, now);
  }

  reserveTinyFish(now = Date.now()) {
    try {
      this.consumeLimits([["tinyfish:global:hour", 20, 3_600_000], ["tinyfish:global:day", 50, 86_400_000]], now);
      return true;
    } catch (error) {
      if (error instanceof RateLimitError) return false;
      throw error;
    }
  }

  consumeDiscoveryJobQuota(owner: string, now = Date.now()) {
    this.consumeLimits([[this.key("discovery:job:" + owner), 20, 3_600_000], ["discovery:jobs:minute", 60, 60_000], ["discovery:jobs:day", 200, 86_400_000]], now);
  }

  reserveHasData(now = Date.now()) {
    try {
      this.consumeLimits([["hasdata:global:day", 6, 86_400_000]], now);
      return true;
    } catch (error) {
      if (error instanceof RateLimitError) return false;
      throw error;
    }
  }

  consumeDomainSearchQuota(domain: string, userId: string, ip?: string, now = Date.now()) {
    const minute = 60_000, hour = 60 * minute, day = 24 * hour;
    const limits: [string, number, number][] = [
      ["domain_search:global:minute", 6, minute], ["domain_search:global:day", 100, day],
      [this.key(`domain_search:domain:${domain}`), 4, hour],
      [this.key(`domain_search:user:${userId}`), 10, hour],
    ];
    if (ip) limits.push([this.key(`domain_search:ip:${ip}`), 10, hour]);
    this.consumeLimits(limits, now);
  }

  consumeVerificationQuota(email: string, domain: string | null, userId: string, ip?: string, smtp = false, now = Date.now()) {
    const minute = 60_000, hour = 60 * minute, day = 24 * hour;
    const limits: [string, number, number][] = [
      ["verification:global:minute", 30, minute], ["verification:global:day", 500, day],
      [this.key(`verification:user:${userId}`), 40, hour],
      [this.key(`verification:email:${email.toLowerCase()}`), 6, hour],
    ];
    if (domain) limits.push([this.key(`verification:domain:${domain}`), 12, hour]);
    if (ip) limits.push([this.key(`verification:ip:${ip}`), 40, hour]);
    if (smtp) limits.push(
      ["verification:smtp:minute", 2, minute], ["verification:smtp:day", 30, day],
      [this.key(`verification:smtp:user:${userId}`), 10, day],
      [this.key(`verification:smtp:email:${email.toLowerCase()}`), 2, day],
      ...(domain ? [[this.key(`verification:smtp:domain:${domain}`), 3, hour] as [string, number, number]] : []),
    );
    this.consumeLimits(limits, now);
  }

  private consumeLimits(limits: [string, number, number][], now: number) {
    // Shared-file writers serialize the complete check-and-increment operation.
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.prepare("DELETE FROM rate_limits WHERE expires_at <= ?").run(now);
      for (const [key, maximum] of limits) {
        const row = this.db.prepare("SELECT count, expires_at FROM rate_limits WHERE key = ?").get(key) as { count: number; expires_at: number } | undefined;
        if (row && row.count >= maximum) throw new RateLimitError(Math.max(1, Math.ceil((row.expires_at - now) / 1000)));
      }
      for (const [key, , duration] of limits) {
        this.db.prepare(`INSERT INTO rate_limits VALUES (?, 1, ?)
          ON CONFLICT(key) DO UPDATE SET count = count + 1`).run(key, now + duration);
      }
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  signup(input: Signup) {
    this.db.prepare(`INSERT INTO waitlist VALUES (?, ?, ?, ?)
      ON CONFLICT(email) DO NOTHING`).run(input.email, new Date().toISOString(), PRIVACY_VERSION, input.referralSource);
  }

  exportRows() {
    return this.db.prepare("SELECT email, created_at, privacy_version, referral_source FROM waitlist ORDER BY created_at, email").all() as {
      email: string; created_at: string; privacy_version: string; referral_source: string;
    }[];
  }

  remove(email: string) {
    this.db.prepare("DELETE FROM waitlist WHERE email = ?").run(email);
  }
  listRows(page: number, pageSize = 25) {
    return this.db.prepare("SELECT email, created_at, privacy_version, referral_source FROM waitlist ORDER BY created_at DESC, email LIMIT ? OFFSET ?").all(pageSize, (page - 1) * pageSize) as ReturnType<WaitlistStore["exportRows"]>;
  }
  count() { return (this.db.prepare("SELECT COUNT(*) AS count FROM waitlist").get() as { count: number }).count; }
  releaseSettings() {
    const row = this.db.prepare("SELECT release_mode, version, updated_at FROM site_settings WHERE id = 1").get() as { release_mode: ManagedReleaseMode; version: number; updated_at: string } | undefined;
    return { mode: row?.release_mode ?? null, version: row?.version ?? 0, updatedAt: row?.updated_at ?? null };
  }
  setReleaseMode(mode: ManagedReleaseMode, expectedVersion: number) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const current = this.releaseSettings();
      if (current.version !== expectedVersion) throw new SettingsConflictError("Settings changed. Refresh before saving again.");
      this.db.prepare(`INSERT INTO site_settings VALUES (1, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET release_mode = excluded.release_mode, version = excluded.version, updated_at = excluded.updated_at`).run(mode, current.version + 1, new Date().toISOString());
      this.db.exec("COMMIT");
      return this.releaseSettings();
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }
  close() { this.db.close(); }
}

export function csvCell(value: string) {
  // Quote every field; prefix spreadsheet formula introducers, including leading whitespace.
  const safe = /^[\s\u0000-\u001f]*[=+@-]/u.test(value) || /^[\t\r\n]/u.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function openWaitlist(path: string) { return new WaitlistStore(path); }
