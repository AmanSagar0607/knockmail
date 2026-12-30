export type CompanyLookup = {
  checkedAt: string;
  candidates: { name: string; description: string; domain: string; source: string }[];
};
export type MxStatus = "present" | "missing" | "unknown";
export type DiscoveryEvidence = { url: string; observedAt: string; excerpt: string; snippet?: boolean; provider?: "hasdata" | "tinyfish"; engine?: "crawl4ai" | "structured_data" };
export type DiscoveryResult = {
  email: string;
  domain: string;
  discoveryMethod: "publicly_found" | "search_snippet";
  verificationStatus: "not_checked";
  checks: { syntax: "valid"; mx: MxStatus; mailbox: "not_checked" };
  evidence: DiscoveryEvidence[];
  checkedAt: string;
  limitations: string[];
};
export type DiscoveryResponse = {
  status: "found" | "not_found" | "needs_domain";
  query: { fullName: string; domain?: string; companyName?: string };
  results: DiscoveryResult[];
  tinyFish?: { checked: number; matched: number; issue?: string };
  hasData?: { checked: number; matched: number; issue?: string };
  profiles?: { provider: string; checked: number; matched: number; skipped?: Record<string, number>; issue?: string; status: string }[];
  coverage?: { skippedPages?: Record<string, number>; checkedPages: number; attemptedPages: number; pageLimit: number; incomplete: boolean };
  sourcesChecked: { url: string; observedAt: string }[];
  checkedAt: string;
  limitations: string[];
};
