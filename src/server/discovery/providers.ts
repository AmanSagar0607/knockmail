import type { Progress } from "./store";

export const providerPolicies = {
  wikidata: { label: "Wikidata", source: "public_company_identity", retryLimit: 0, retention: "memory" },
  website: { label: "Company website", source: "official_pages", retryLimit: 0, retention: "memory" },
  tinyfish: { label: "TinyFish", source: "public_search_snippets", retryLimit: 0, retention: "memory" },
  hasdata: { label: "HasData", source: "company_search_snippets", retryLimit: 0, retention: "memory" },
  bluesky: { label: "Bluesky", source: "public_profile_api", retryLimit: 0, retention: "memory" },
  github: { label: "GitHub", source: "public_profile_api", retryLimit: 0, retention: "memory" },
  gitlab: { label: "GitLab", source: "public_profile_api", retryLimit: 0, retention: "memory" },
} as const;
export type ProviderId = keyof typeof providerPolicies;

// Per-search optional-provider concurrency. Adapters retain their own request budgets,
// endpoint allowlists, timeouts and parsing rules; the parent deadline covers queued work.
export class ProviderRunner {
  private active = 0;
  private waiting: Array<() => void> = [];
  constructor(private signal: AbortSignal, private progress?: (event: Progress) => void, private concurrency = 2) {}
  private emit(event: Progress) { try { this.progress?.(event); } catch { /* A progress sink cannot bypass provider cleanup. */ } }
  async run<T>(provider: ProviderId, operation: () => Promise<T>): Promise<T> {
    this.emit({ provider, state: "queued" });
    await new Promise<void>((resolve, reject) => {
      const start = () => {
        this.signal.removeEventListener("abort", cancel);
        if (this.signal.aborted) { reject(new Error("Provider canceled")); return; }
        this.active++; resolve();
      };
      const cancel = () => {
        const index = this.waiting.indexOf(start);
        if (index >= 0) this.waiting.splice(index, 1);
        this.signal.removeEventListener("abort", cancel);
        reject(new Error("Provider canceled"));
      };
      if (this.signal.aborted) return cancel();
      this.signal.addEventListener("abort", cancel, { once: true });
      if (this.active < this.concurrency) start(); else this.waiting.push(start);
    });
    this.emit({ provider, state: "running" });
    try {
      const value = await operation();
      const report = value as { checked?: number; issue?: string };
      this.emit({ provider, state: report?.issue ? "unavailable" : "complete", checked: report?.checked });
      return value;
    } catch (error) { this.emit({ provider, state: "unavailable" }); throw error; }
    finally { this.active--; this.waiting.shift()?.(); }
  }
}
