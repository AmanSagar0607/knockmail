import { HttpError } from "../http";
import { searchProfiles } from "./profiles";
import type { searchSnippets } from "./hasdata";
import { resolveMx } from "node:dns/promises";
import type { DiscoveryResponse, MxStatus } from "@/lib/discovery";
import { abortable, type PublicTransport } from "../network/public-web";
import { crawlPublicSite } from "../network/public-site";
import type { DiscoveryInput } from "./schema";
import { extractPublicContacts } from "./extract";

export async function checkMx(domain: string, signal: AbortSignal): Promise<MxStatus> {
  try {
    const records = await abortable(resolveMx(domain), AbortSignal.any([signal, AbortSignal.timeout(2500)]));
    return records.length && records.some(record => record.exchange && record.exchange !== ".") ? "present" : "missing";
  } catch (error) {
    return ["ENODATA", "ENOTFOUND"].includes((error as NodeJS.ErrnoException).code ?? "") ? "missing" : "unknown";
  }
}

export async function runDiscovery(input: DiscoveryInput, signal: AbortSignal, dependencies?: {
  crawl4ai?: boolean;
  snippets?: (name: string, domain: string) => ReturnType<typeof searchSnippets>;
  profileFetch?: typeof fetch; transport?: PublicTransport; mx?: typeof checkMx; now?: () => Date;
}): Promise<DiscoveryResponse> {
  const now = dependencies?.now ?? (() => new Date());
  const response: DiscoveryResponse = {
    status: input.domain ? "not_found" : "needs_domain", query: input, results: [], sourcesChecked: [],
    checkedAt: now().toISOString(),
    limitations: ["Only a small set of public pages on the confirmed company domain is checked.", "A published address can be outdated or belong to someone with the same name. Review the source.", "Mailbox ownership and deliverability have not been checked."],
  };
  if (!input.domain) {
    response.limitations = ["Confirm the company's official domain to continue. Companies with similar names can have different websites."];
    return response;
  }
  const domain = input.domain;
  const snippets = input.hasData && dependencies?.snippets
    ? dependencies.snippets(input.fullName, domain).catch(() => ({ checked: 0, matches: [], issue: "HasData is unavailable." }))
    : undefined;
  const results = new Map<string, { email: string; evidence: DiscoveryResponse["results"][number]["evidence"] }>();
  const profiles = input.publicProfiles ? Promise.all((["GitHub", "GitLab"] as const).map(provider =>
    searchProfiles(provider, input.fullName, domain, signal, dependencies?.profileFetch))) : undefined;
  const report = await crawlPublicSite(domain, signal, {
    profileName: input.fullName, crawl4ai: dependencies?.crawl4ai,
    fallbackOnFailure: true, allowEmptyReport: !!profiles || !!snippets, pageLimit: 5, depthLimit: 2, transport: dependencies?.transport, now,
    visit: page => {
      const extracted = extractPublicContacts(page.body, page.url, input.fullName, domain, page.blocks);
      for (const { email, excerpt } of extracted.contacts) {
        const result = results.get(email) ?? { email, evidence: [] };
        if (!result.evidence.some(item => item.url === page.url)) result.evidence.push({ url: page.url, observedAt: page.observedAt, excerpt, ...(page.engine ? { engine: page.engine } : {}) });
        results.set(email, result);
      }
      return { links: extracted.links, preferred: extracted.preferred };
    },
  });
  if (profiles) {
    const reports = await profiles;
    if (!snippets && !report.sourcesChecked.length && !reports.some(source => source.checked || source.status === "checked")) {
      throw new HttpError(503, "No sources were available. Please try again later.");
    }
    response.profiles = [];
    for (const source of reports) {
      response.profiles.push({ provider: source.provider, checked: source.checked, matched: source.matches.length, skipped: source.skipped, issue: source.issue, status: source.status });
      for (const { email, url, excerpt } of source.matches) {
        const item = results.get(email) ?? { email, evidence: [] };
        item.evidence.push({ url, excerpt, observedAt: now().toISOString() });
        results.set(email, item);
      }
    }
    response.limitations.push("Public profiles are self-reported. An exact name and email domain cannot establish current employment.");
  }
  if (snippets) {
    const { matches, checked, issue } = await snippets;
    response.hasData = { checked, matched: matches.length, issue };
    if (issue && !report.sourcesChecked.length && !response.profiles?.some(source => source.checked || source.status === "checked")) {
      throw new HttpError(503, "Company pages were unavailable. " + issue);
    }
    for (const { email, url, excerpt } of matches) {
      const item = results.get(email) ?? { email, evidence: [] };
      if (!item.evidence.some(source => source.url === url)) {
        item.evidence.push({ url, excerpt, observedAt: now().toISOString(), snippet: true });
      }
      results.set(email, item);
    }
    if (matches.length) response.limitations.push("Google snippets can be stale. Check the linked page before relying on a match.");
  }
  response.sourcesChecked = report.sourcesChecked;
  response.coverage = {
    checkedPages: report.sourcesChecked.length, attemptedPages: report.attemptedPages,
    skippedPages: report.skippedPages, pageLimit: report.pageLimit, incomplete: report.incomplete || !!response.hasData?.issue || !!response.profiles?.some(source => source.status !== "checked"),
  };
  response.limitations.push(...report.limitations);
  const mailDomains = [...new Set([...results.values()].map(result => result.email.split("@")[1]))].slice(0, 5);
  const mailChecks = new Map(await Promise.all(mailDomains.map(async mailDomain =>
    [mailDomain, await (dependencies?.mx ?? checkMx)(mailDomain, signal)] as const)));
  response.checkedAt = now().toISOString();
  response.results = [...results.values()].slice(0, 5).map(result => {
    const mx = mailChecks.get(result.email.split("@")[1]) ?? "unknown";
    const snippetOnly = result.evidence.every(source => source.snippet);
    return {
    ...result, domain: result.email.split("@")[1], discoveryMethod: snippetOnly ? "search_snippet" : "publicly_found", verificationStatus: "not_checked",
    checks: { syntax: "valid", mx, mailbox: "not_checked" }, checkedAt: response.checkedAt,
    limitations: [snippetOnly ? "Google showed the name and address in a snippet. The current page and identity are unconfirmed." : "The name and address appear together in a public page section. Confirm the identity using the source.",
      mx === "present" ? "Mail records exist for the company domain. This does not confirm this mailbox." :
        mx === "missing" ? "No usable mail records were found for the company domain." : "Company mail records could not be confirmed.",
      "No email was sent and no mailbox probe was performed."],
    };
  });
  if (response.results.length) response.status = "found";
  response.limitations = [...new Set(response.limitations)];
  return response;
}
