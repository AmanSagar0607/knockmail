import robotsParser from "robots-parser";
import { paceDomain } from "./domain-pacing";
import { selectCrawlRequest } from "./crawlee-frontier";
import { cacheableRobots, navigationCache, robotsCache } from "./discovery-cache";
import { selectStaffMap, matchesProfilePath, renderBlocks, sitemapLinks, type MarkdownBlock } from "./crawl4ai";
import { HttpError } from "../http";
import { assertPublicUrl, CRAWLER_AGENT, createPublicTransport, PublicWebError, type PublicTransport } from "./public-web";

export type SitePage = { url: string; body: string; observedAt: string; blocks?: MarkdownBlock[]; engine?: "crawl4ai" };
export async function crawlPublicSite(domain: string, parentSignal: AbortSignal, options: {
  pageLimit: number; depthLimit: number; stopWhen?: () => boolean; timeBudgetMs?: number;
  crawl4ai?: boolean; profileName?: string;
  visit: (page: SitePage) => { links: string[]; preferred?: string };
  transport?: PublicTransport; now?: () => Date; fallbackOnFailure?: boolean; allowEmptyReport?: boolean;
}) {
  const deadline = options.timeBudgetMs === undefined ? undefined : AbortSignal.timeout(Math.max(50, Math.min(35000, options.timeBudgetMs)));
  const signal = deadline ? AbortSignal.any([parentSignal, deadline]) : parentSignal;
  const budgetExpired = () => !!deadline?.aborted && !parentSignal.aborted;
  const pageLimit = Math.max(1, Math.min(8, options.pageLimit));
  const depthLimit = Math.max(0, Math.min(2, options.depthLimit));
  const network = options.transport ? undefined : createPublicTransport(domain);
  const transport: PublicTransport = options.transport ?? ((url, settings) => network!(url, {
    ...settings, beforeRequest: async target => {
      await settings.beforeRequest?.(target);
      const policy = robots.get(target.origin);
      const declared = policy?.getCrawlDelay(CRAWLER_AGENT);
      await paceDomain(target.hostname, declared && Number.isFinite(declared) ? declared * 1000 : 1000, settings.signal);
    },
  }));
  const useCache = !options.transport;
  const now = options.now ?? (() => new Date());
  const robots = new Map<string, ReturnType<typeof robotsParser> | null>();
  const lastAccess = new Map<string, number>();
  const sourcesChecked: { url: string; observedAt: string }[] = [];
  const limitations = new Set<string>();
  const pending: { block: MarkdownBlock; url: string; observedAt: string }[] = [];
  let fullPagesScheduled = 0, pipelineFailed = false, pipelineProcessed = false;
  let pipeline = Promise.resolve();
  const convert = async (items: typeof pending) => {
    if (signal.aborted || options.stopWhen?.()) return;
    const lines = await renderBlocks(items.map(item => item.block), signal);
    if (signal.aborted || options.stopWhen?.()) return;
    pipelineProcessed = true;
    for (const [index, line] of lines.entries()) {
      if (!line) continue;
      const { url, observedAt } = items[index];
      const sections = line.split(/\n(?=#{1,6} )/);
      const paragraphs = (sections.length > 1 ? sections : line.split(/\n\s*\n/)).filter(part => part.length <= 700);
      for (const paragraph of paragraphs) {
        if (options.stopWhen?.()) break;
        const heading = paragraph.match(/^#{1,6}\s+([^\n]+)/)?.[1];
        if (heading && options.profileName && heading !== "Contact card" &&
            !heading.normalize("NFKC").toLowerCase().includes(options.profileName.normalize("NFKC").toLowerCase())) continue;
        const safe = paragraph.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
        options.visit({ url, observedAt, engine: "crawl4ai", body: "<p>" + safe + "</p>" });
      }
    }
  };
  const schedule = (item: typeof pending[number]) => {
    // At most one active conversion per search; share the existing bounded Python worker.
    pipeline = pipeline.then(async () => { if (!pipelineFailed) await convert([item]); }).catch(() => {
      if (!signal.aborted && !options.stopWhen?.()) pipelineFailed = true;
    });
  };
  let mapped = false;
  let nonPublicDns = false;
  const started = performance.now();
  let extractionTimeReserved = false;
  const permitted = async (url: URL) => {
    if (!robots.has(url.origin)) {
      let policy: ReturnType<typeof robotsParser> | null = null;
      try {
        const resource = new URL("/robots.txt", url.origin);
        const cached = useCache ? robotsCache.get(url.origin) : undefined;
        const result = cached !== undefined ? { status: 200, contentType: "text/plain", body: cached }
          : await transport(resource, { signal });
        if (result.status === 404 || result.status === 410) policy = robotsParser(resource.href, "");
        else if (result.status >= 200 && result.status < 300 && /text\/plain|text\/html/.test(result.contentType)) policy = robotsParser(resource.href, result.body);
        if (useCache && cached === undefined && policy) {
          const safe = cacheableRobots(result.body);
          if (safe !== undefined) robotsCache.set(url.origin, safe);
        }
      } catch (error) {
        if (error instanceof PublicWebError && error.reason === "non_public_dns") nonPublicDns = true;
        // A failed policy fetch does not grant access.
      }
      robots.set(url.origin, policy);
    }
    const policy = robots.get(url.origin);
    if (!policy || policy.isAllowed(url.href, CRAWLER_AGENT) === false) throw new PublicWebError("blocked");
    const declared = policy.getCrawlDelay(CRAWLER_AGENT);
    const delay = Math.max(1, declared !== undefined && Number.isFinite(declared) ? declared : 1) * 1000;
    if (delay > 5000) throw new PublicWebError("blocked");
    const remaining = (lastAccess.get(url.origin) ?? 0) + delay - Date.now();
    if (remaining > 0) await new Promise<void>((resolve, reject) => {
      const aborted = () => { clearTimeout(timer); signal.removeEventListener("abort", aborted); reject(new PublicWebError("timeout")); };
      const timer = setTimeout(() => { signal.removeEventListener("abort", aborted); resolve(); }, remaining);
      signal.addEventListener("abort", aborted, { once: true });
      if (signal.aborted) aborted();
    });
    signal.throwIfAborted();
    lastAccess.set(url.origin, Date.now());
  };
  const queue = [{ url: `https://${domain}/`, depth: 0 }];
  const scheduled = new Set(queue.map(item => item.url));
  const discovered = new Set<string>();
  const enqueue = (candidate: string, depth: number) => {
    if (depth > depthLimit || queue.length >= 32) return;
    try {
      const url = new URL(candidate);
      url.hash = "";
      assertPublicUrl(url, domain);
      if (!scheduled.has(url.href)) { scheduled.add(url.href); queue.push({ url: url.href, depth }); }
    } catch { /* Scope and URL rules apply to every candidate, including adapter-provided links. */ }
  };
  for (const link of useCache ? navigationCache.get(domain) ?? [] : []) {
    try { assertPublicUrl(new URL(link), domain); discovered.add(link); enqueue(link, 1); } catch { /* Recheck every cached URL. */ }
  }
  let attemptedPages = 0, failed = false, networkBudgetReached = false;
  const skippedPages: Record<string, number> = {};
  const skipPage = (reason: string) => { skippedPages[reason] = (skippedPages[reason] ?? 0) + 1; };
  while (queue.length && attemptedPages < pageLimit && !signal.aborted) {
    if (options.stopWhen?.()) break;
    // Leave time for the local worker after useful pages have been fetched.
    if (pending.length && performance.now() - started >= 18000) {
      extractionTimeReserved = true;
      break;
    }
    const current = await selectCrawlRequest(queue);
    queue.splice(queue.findIndex(item => item.url === current.url), 1);
    attemptedPages++;
    let homeOrigin = new URL(current.url).origin, successful = false;
    try {
      signal.throwIfAborted();
      const page = await transport(new URL(current.url), { signal, beforeRequest: permitted });
      const actual = new URL(page.url);
      assertPublicUrl(actual, domain);
      homeOrigin = actual.origin;
      if (page.status !== 200 || !/^(text\/html|application\/xhtml\+xml)/.test(page.contentType)) {
        failed = true;
        skipPage(page.status === 200 ? "Unsupported page type" : "HTTP " + page.status);
      } else {
        successful = true;
        if (!sourcesChecked.some(source => source.url === page.url)) {
          const observedAt = now().toISOString();
          sourcesChecked.push({ url: page.url, observedAt });
          if (page.body.includes("/cdn-cgi/l/email-protection")) {
            limitations.add("Some email links on the checked pages are protected and were not decoded.");
          }
          const blocks: MarkdownBlock[] | undefined = options.crawl4ai ? [] : undefined;
          const extracted = options.visit({ url: page.url, body: page.body, observedAt, blocks });
          if (options.stopWhen?.()) break;
          if (options.crawl4ai && fullPagesScheduled < 5 && Buffer.byteLength(page.body) <= 1048576) {
            fullPagesScheduled++;
            const item = { block: { html: page.body, visible: "", fullPage: true }, url: page.url, observedAt };
            if (deadline) schedule(item); else pending.push(item);
          }
          // A detached fragment can lose the staff heading that identifies its owner.
          // Named searches use the full-page sections, not unscoped fragments.
          for (const block of options.profileName ? [] : blocks ?? []) {
            if (pending.length < 100) pending.push({ block, url: page.url, observedAt });
          }
          if (current.depth < depthLimit) {
            for (const link of extracted.links.slice(0, 12)) {
              discovered.add(link);
              enqueue(link, current.depth + 1);
            }
            const priority = queue.findIndex(item => item.url === extracted.preferred);
            if (priority > 0) queue.unshift(...queue.splice(priority, 1));
            queue.sort((a, b) => {
              const rank = (value: string) => !discovered.has(value) ? 3
                : /\/(?:meet-the-team|team|people)\/?$/i.test(new URL(value).pathname) ? 0
                : /\/(?:contact|contact-us)\/?$/i.test(new URL(value).pathname) ? 1 : 2;
              return rank(a.url) - rank(b.url);
            });
            if (useCache) {
              const publicLinks = [...discovered].filter(link => /team|people|staff|leadership|directory|about|contact/i.test(new URL(link).pathname)).slice(0, 32);
              if (publicLinks.length) navigationCache.set(domain, publicLinks);
            }
            const hasContactPage = queue.some(item => discovered.has(item.url) && /\/(?:meet-the-team|team|contact|contact-us|people)\/?$/i.test(new URL(item.url).pathname));
            if (!mapped && current.depth === 0 && !hasContactPage && (options.profileName ? !extracted.preferred : options.crawl4ai && queue.length < pageLimit - 1)) {
              mapped = true;
              try {
                const declared = robots.get(homeOrigin)?.getSitemaps() ?? [];
                const sitemap = new URL("/sitemap.xml", homeOrigin);
                for (const entry of declared.slice(0, 8)) {
                  if (!entry.startsWith(homeOrigin + "/") || !/^\/[-a-z0-9_/]*sitemap[-a-z0-9_]*\.xml$/i.test(entry.slice(homeOrigin.length))) continue;
                  sitemap.pathname = entry.slice(homeOrigin.length);
                  break;
                }
                const readMap = async (url: URL) => {
                  const map = await transport(url, { signal, beforeRequest: permitted });
                  assertPublicUrl(new URL(map.url), domain);
                  return map.status === 200 && /^(application\/xml|text\/xml|text\/plain)(?:;|$)/.test(map.contentType) ? map : undefined;
                };
                let map = await readMap(sitemap);
                if (map && options.profileName) {
                  const child = selectStaffMap(map.body, new URL(map.url));
                  if (child) map = await readMap(child);
                }
                if (map) {
                  const before = queue.length;
                  const links = sitemapLinks(map.body, domain, options.profileName);
                  for (const link of links) enqueue(link, 1);
                  if (options.profileName && links.length && matchesProfilePath(decodeURIComponent(new URL(links[0]).pathname), options.profileName)) {
                    const preferred = queue.findIndex(item => item.url === links[0]);
                    if (preferred > 0) queue.unshift(...queue.splice(preferred, 1));
                  }
                  if (queue.length > before) limitations.add("The company sitemap suggested pages. Only checked pages count as evidence.");
                }
              } catch { /* Optional sitemap failure leaves the normal queue intact. */ }
            }
          }
        } else skipPage("Duplicate destination");
      }
    } catch (error) {
      if (error instanceof PublicWebError && error.reason === "non_public_dns") nonPublicDns = true;
      if (!successful) skipPage(options.stopWhen?.() ? "Stopped after match" : budgetExpired() ? "Fast time budget reached" : error instanceof PublicWebError && error.code === "blocked" ? "Access restricted"
        : signal.aborted ? "Search stopped" : "Request failed");
      if (!options.stopWhen?.()) failed = true;
      if (error instanceof PublicWebError && error.code === "blocked") limitations.add("Some pages could not be accessed under public-network or robots.txt restrictions.");
      if (error instanceof PublicWebError && error.code === "budget") networkBudgetReached = true;
    }
    if (current.depth === 0 && !successful && options.fallbackOnFailure) enqueue(`https://www.${domain}/`, 0);
    if (current.depth === 0 && (successful || options.fallbackOnFailure)) {
      for (const path of ["team", "about", "contact"]) enqueue(new URL(`/${path}`, homeOrigin).href, 1);
    }
    if (networkBudgetReached) break;
  }
  await pipeline;
  if (signal.aborted && !sourcesChecked.length && !options.stopWhen?.() && !budgetExpired()) throw new HttpError(408, "The search timed out. Try again later.");
  if (!options.allowEmptyReport && !sourcesChecked.length && failed && !options.stopWhen?.() && !budgetExpired()) throw new HttpError(503, nonPublicDns
    ? "The company domain resolved to a non-public network address. Public discovery is unavailable."
    : "Public company pages could not be checked. Check the official domain or try again later.");
  if (pending.length && !signal.aborted && !options.stopWhen?.()) {
    try {
      await convert(pending);
    } catch {
      if (!options.stopWhen?.()) {
        failed = true;
        limitations.add("Local Markdown extraction was unavailable. Standard page results are included.");
      }
    }
  }
  if (pipelineProcessed) limitations.add("Crawl4AI processed eligible page content. Evidence identifies any additional matches.");
  if (pipelineFailed) { failed = true; limitations.add("Local Markdown extraction was unavailable. Standard page results are included."); }
  const timeBudgetReached = budgetExpired() && !options.stopWhen?.();
  if (timeBudgetReached) limitations.add("The fast company-page time budget was reached. This is a partial search; turn off fast mode to check more pages and content.");
  const stoppedAfterMatch = !!options.stopWhen?.();
  if (stoppedAfterMatch) limitations.add("Fast search stopped the company crawl after a published candidate was found. Other pages and additional evidence were not checked.");
  const pageLimitReached = attemptedPages >= pageLimit && queue.length > 0;
  if (extractionTimeReserved) limitations.add("Crawling stopped early to leave time for local extraction. Additional pages may contain contacts.");
  if (failed || signal.aborted && !stoppedAfterMatch) limitations.add("Some pages were unavailable or could not be checked within the search limits.");
  if (pageLimitReached) limitations.add(`The ${pageLimit === 5 ? "five" : pageLimit === 8 ? "eight" : pageLimit}-page search limit was reached. Other public pages may contain additional information.`);
  if (networkBudgetReached) limitations.add("The total network-request budget was reached.");
  return { timeBudgetReached, stoppedAfterMatch, skippedPages, sourcesChecked, attemptedPages, pageLimit, limitations: [...limitations], incomplete: timeBudgetReached || stoppedAfterMatch || failed || signal.aborted || pageLimitReached || networkBudgetReached || extractionTimeReserved };
}
