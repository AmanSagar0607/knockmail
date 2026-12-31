import type { DiscoveryEvidence } from "@/lib/discovery";

export function assessEvidence(evidence: DiscoveryEvidence[]) {
  const basis = !evidence.length ? "none" : evidence.some(row => !row.snippet && !row.provider && !row.engine || row.engine === "crawl4ai") ? "page_section"
    : evidence.some(row => row.engine === "structured_data") ? "structured_record"
    : evidence.some(row => row.provider === "github" || row.provider === "gitlab" || row.provider === "bluesky") ? "public_profile" : "search_snippet";
  const hosts = evidence.flatMap(row => { try { const url = new URL(row.url); return url.protocol === "https:" ? [url.hostname.replace(/^www\./, "")] : []; } catch { return []; } });
  return { basis, sourceHosts: new Set(hosts).size,
    identity: "unconfirmed" as const, probability: "not_calibrated" as const,
    detail: "Evidence describes where the address was published. It is not a probability of correct identity or delivery." };
}
