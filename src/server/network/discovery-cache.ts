// Public navigation/policy metadata only. Never cache person queries, page HTML or results.
export class MetadataCache<T> {
  private entries = new Map<string, { value: T; expires: number }>();
  constructor(private ttl: number, private maximum = 128, private now = Date.now) {}
  get(key: string): T | undefined {
    const item = this.entries.get(key);
    if (!item) return;
    if (item.expires <= this.now()) { this.entries.delete(key); return; }
    return structuredClone(item.value);
  }
  set(key: string, value: T) {
    if (Buffer.byteLength(JSON.stringify(value)) > 32000) return;
    for (const [oldKey, item] of this.entries) if (item.expires <= this.now()) this.entries.delete(oldKey);
    this.entries.delete(key);
    while (this.entries.size >= this.maximum) this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key, { value: structuredClone(value), expires: this.now() + this.ttl });
  }
  clear() { this.entries.clear(); }
}
export const robotsCache = new MetadataCache<string>(5 * 60000);
export const navigationCache = new MetadataCache<string[]>(10 * 60000);

export function cacheableRobots(body: string): string | undefined {
  const lines = body.split(/\r?\n/).map(line => line.trim()).filter(line => /^(user-agent|allow|disallow|crawl-delay|sitemap)\s*:/i.test(line));
  const policy = lines.join("\n");
  if (lines.length <= 512 && Buffer.byteLength(policy) <= 32000) return policy;
}
