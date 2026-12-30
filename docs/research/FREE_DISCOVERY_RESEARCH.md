# Free discovery infrastructure for KnockMail

Research checked against primary project documentation. Recommendations below are proposed work, not implemented capabilities or measured speed improvements.

## Recommendation

Keep the existing TypeScript public-network transport and Crawl4AI extraction. Improve scheduling, reuse and identity association before adding more crawling frameworks. Open-source software removes a software-service dependency, but operating servers, browsers and storage still consumes resources.

The current code launches a Python subprocess when a search needs Markdown extraction. A long-running local worker could avoid repeated Python imports. The current crawler also fetches several pages sequentially before Markdown conversion. Earlier extraction and an unambiguous-match stopping rule could reduce unnecessary work. Measure both changes on identical fixtures and public-source samples before making latency claims.

The last benchmark exposed a wrong-person association at Debbie Fortune. Fix that before optimizing return speed. Name, role and email must remain associated within the same contact object or bounded card. A nearby name in a biography is insufficient.

## Open-source projects

| Project | Useful role | Fit for KnockMail |
| --- | --- | --- |
| [Crawl4AI](https://github.com/unclecode/crawl4ai) | Existing Markdown extraction; optional URL seeding and rendering | Retain local extraction. Evaluate a persistent bounded worker. Any URL discovery or rendering must retain public-address, robots, redirect and resource limits. |
| [Crawlee](https://github.com/apify/crawlee) | TypeScript crawling infrastructure, HTTP/browser workflows and queues | Best candidate if the current scheduler becomes difficult to maintain. Evaluate a small adapter before any replacement. Self-hosted library use does not require Apify hosting. |
| [extruct](https://github.com/scrapinghub/extruct) | Extract JSON-LD, Microdata, RDFa and other embedded metadata | High-value experiment for Person/Organization contact objects. Metadata may be stale or incorrect. Preserve its provenance and do not treat it as mailbox verification. |
| [Scrapy](https://docs.scrapy.org/en/latest/topics/autothrottle.html) | Python crawler scheduling with adaptive throttling | Suitable for a later background indexing service. Adding a second crawler framework now would increase maintenance. |
| [Trafilatura](https://github.com/adbar/trafilatura) | Text and metadata extraction | Secondary experiment. General-purpose cleaned text can lose staff-card boundaries, so it should not decide identity matches alone. |
| [SearXNG](https://docs.searxng.org/dev/search_api.html) | Optional self-hosted metasearch to discover candidate pages | Use for URLs, followed by official-site confirmation. JSON must be enabled. Many public instances disable machine-readable formats. Upstream availability remains a dependency. |

The installed Crawl4AI version observed during research is 0.9.2. Before adopting AsyncUrlSeeder for untrusted domains, review the upstream [sitemap traversal advisory](https://github.com/unclecode/crawl4ai/security/advisories/GHSA-8x85-mx8f-wj4v), fixed in 0.9.6. Current KnockMail uses its own bounded network/sitemap path; this is a dependency-adoption condition, not evidence that the current path is affected.

## Free APIs, datasets and directories

| Source | What it can contribute | Boundaries |
| --- | --- | --- |
| [Wikidata](https://www.wikidata.org/wiki/Wikidata:Data_access) | Company names, descriptions and listed official websites | CC0 structured data; incomplete coverage. Already used in KnockMail's company suggestions. It is not a professional-email directory. |
| [Common Crawl](https://commoncrawl.org/get-started) | Historical URL discovery and archived public pages | Freely accessible crawl data. Use URL candidates to locate relevant official pages, then confirm live evidence. It is a sampled archive, not complete or real-time coverage. See its [FAQ](https://commoncrawl.org/faq). |
| [UK Companies House](https://developer.company-information.service.gov.uk/) | UK legal-company identity and search | A separate identity source, not a verified contact-email database. API credentials required. Default limit is 600 requests per five minutes under the [developer guidelines](https://developer.company-information.service.gov.uk/developer-guidelines/). |
| [ROR](https://ror.readme.io/docs/rest-api) | Research-organization names, identifiers and matching | Useful for university/research-employer discovery. Documentation currently permits access without registration, limited to 2,000 requests per five minutes per IP. It does not provide a general employee-email directory. |
| [GitHub public profiles](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) | Optional explicitly published developer-profile data | Existing optional source. REST defaults are 60 unauthenticated requests/hour and generally 5,000 authenticated requests/hour; search endpoints have stricter limits. Missing public email stays missing. |

Trade associations, chambers, conference speaker pages and sector directories can supply company and professional-profile URLs. Treat each as a separate source with its own permitted uses and attribution. Do not assume free browsing means unlimited automated collection or redistribution. Official-site evidence should remain distinguishable from third-party listings.

## Proposed implementation order

1. Fix the wrong-person regression and expand synthetic tests for biographies, adjacent cards, shared addresses and contact modals.
2. Use a persistent local Crawl4AI worker, with a small queue, process health checks, cancellation and memory bounds. Extract as useful pages arrive.
3. Add structured-data parsing and explicit per-source engine attribution. Never fill missing email addresses by guessing.
4. Cache public robots policies, DNS answers within their validity, sitemap URL maps and discovered team-page URLs with short freshness bounds. This proposes caching navigation metadata, not raw person searches, contact results or page bodies. Recheck suppression and public-network policy on every use.
5. Add small, controlled concurrency across permitted requests while honoring per-site pacing and existing quotas. Shared per-domain pacing is needed before parallelizing requests within one company.
6. Evaluate Common Crawl URL discovery and optional self-hosted SearXNG when direct official-site discovery produces no useful page candidates.
7. Consider Crawlee/Scrapy background indexing only after measuring whether the existing scheduler is the actual bottleneck.

## Validation

Use identical inputs and fresh isolated test databases. Report correct matches, wrong-person matches, accessible no-matches and access failures separately. Record median and p95 latency, requests/pages per search, cold versus warm worker timing, and added matches by source. Do not hide retries in first-pass accuracy. Existing 403 responses and non-public DNS answers must remain access failures.

No new package, provider account or deployment was created for this research. The pending finder-fix task was paused for this research request.
