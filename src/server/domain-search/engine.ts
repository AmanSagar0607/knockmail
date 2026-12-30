import type { DomainContact, DomainSearchResponse } from "@/lib/domain-search";
import { addressKind } from "@/lib/address-kind";
import { extractDomainContacts } from "../discovery/extract";
import { crawlPublicSite } from "../network/public-site";
import type { PublicTransport } from "../network/public-web";

export type DomainSearchDependencies = { transport?: PublicTransport; now?: () => Date; crawl4ai?: boolean };

export async function runDomainSearch(domain: string, signal: AbortSignal, dependencies: DomainSearchDependencies = {}): Promise<DomainSearchResponse> {
  const now = dependencies.now ?? (() => new Date());
  const contacts = new Map<string, DomainContact>();
  let resultLimitReached = false;
  const report = await crawlPublicSite(domain, signal, {
    crawl4ai: dependencies.crawl4ai,
    pageLimit: 8, depthLimit: 2, fallbackOnFailure: true, transport: dependencies.transport, now,
    visit: page => {
      const extracted = extractDomainContacts(page.body, page.url, domain, page.blocks);
      for (const { email, excerpt, engine } of extracted.contacts) {
        const existing = contacts.get(email);
        if (existing) {
          if (existing.evidence.length < 3 && !existing.evidence.some(source => source.url === page.url)) {
            existing.evidence.push({ url: page.url, observedAt: page.observedAt, excerpt, engine: page.engine ?? engine });
          }
        } else if (contacts.size < 25) {
          contacts.set(email, {
            email, domain: email.slice(email.lastIndexOf("@") + 1), kind: addressKind(email),
            discoveryMethod: "publicly_found", verificationStatus: "not_checked", checks: { syntax: "valid", mailbox: "not_checked" },
            checkedAt: page.observedAt, evidence: [{ url: page.url, observedAt: page.observedAt, excerpt, engine: page.engine ?? engine }],
            limitations: ["Published on the checked company website. A person's identity or ownership has not been inferred.",
              "The address may be outdated. Mail routing and this mailbox have not been checked."],
          });
        } else resultLimitReached = true;
      }
      return { links: extracted.links };
    },
  });
  const checkedAt = now().toISOString();
  const results = [...contacts.values()].sort((a, b) => a.email.localeCompare(b.email)).map(item => ({ ...item, checkedAt }));
  const limitations = [
    "This is a bounded search of public pages on the supplied domain, not a complete company directory.",
    "Only addresses actually published on the checked site are returned. No address patterns or identities are inferred.",
    "Addresses may be outdated, and different address variants can refer to the same mailbox.",
    "Role-address labels are heuristic. Other addresses are unclassified and may also be shared.",
    "No email was sent and no mailbox probe was performed.",
    ...report.limitations,
  ];
  if (resultLimitReached) limitations.push("The 25-address result limit was reached. Additional published addresses may exist.");
  return {
    status: results.length ? "found" : "not_found", domain, results, checkedAt, sourcesChecked: report.sourcesChecked,
    coverage: { pagesChecked: report.sourcesChecked.length, pagesAttempted: report.attemptedPages, pageLimit: 8, resultLimit: 25, resultLimitReached, incomplete: report.incomplete || resultLimitReached },
    limitations,
  };
}
