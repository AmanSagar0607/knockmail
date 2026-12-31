# Email discovery

## Faster first-candidate searches

The finder UI defaults **Stop after the first published candidate** to checked. This sends `fast:true` to the same service. A qualifying page or optional-source candidate stops the remaining company crawl; an in-flight website request is canceled and pending local conversion results are discarded. Source evidence and normal policy/domain checks remain required. Already-selected optional sources still finish, so a slow provider can still affect latency. The result explicitly reports partial coverage and `coverage.stoppedAfterMatch`;0checked pages means the website was not independently checked, not that a page-backed match was found.

Uncheck the option to keep the normal bounded crawl and seek additional evidence. Existing callers/jobs without `fast:true` retain that behavior. Fast mode also limits the company-page phase to five seconds, including local conversion. Crawl4AI starts converting eligible fetched pages while later pages load, with at most one active conversion per search. On budget expiry, results carry `coverage.timeBudgetReached` and an explicit partial-search notice. No match within this limit is not proof that no public email exists;uncheck fast mode for the longer bounded crawl. Selected optional services retain their own deadlines,so the complete lookup can exceed five seconds. No public result implies verified identity, current employment or mailbox delivery. No implementation can guarantee published contact details for every employee/company or access to restricted pages.

## Optional free Bluesky source

The unchecked **Include Bluesky public profiles** option needs no API key. Selecting it sends a quoted full-name query to Bluesky public actor search, independently of GitHub/GitLab or TinyFish. One request reviews at most ten bios within4.5s and128KB, with no redirects/retries/pagination. Exact normalized profile name and an explicit compatible work address on the confirmed company email domain are required; visibility/moderation-labeled profiles, personal/masked/ambiguous emails are excluded. Results retain profile links/timestamps and a separate Bluesky report; they do not verify identity, current employment or a mailbox. Existing service policy and optional retention apply. Upstream caching/logging may apply. See [source research and adapter policy](research/FREE_PUBLIC_SOURCES.md).

## Optional TinyFish search source

Set `TINYFISH_API_KEY` on the server to a dedicated Hobby/free-plan key, then restart. The finder shows an unchecked **Include TinyFish search snippets** option only when a key is configured. Without a key or explicit selection, no TinyFish request runs. The existing Crawlee schedule, guarded company-page transport and optional Crawl4AI extraction continue independently. No new dependency is required.

At most two complementary [TinySearch](https://docs.tinyfish.ai/tinysearch/api/search) GET requests use `https://api.search.tinyfish.ai/`. The first quotes the full name and company-email domain. If it finds no qualifying address, the fallback uses the full name, a company-domain stem and email/contact terms, excluding five frequently masked directory hosts. It stops on a qualifying match or any provider error. Both requests share one 6.5-second deadline, each response is capped at512,000 bytes and ten results, and each outgoing attempt reserves the existing shared SQLite budget. There are no automatic failure retries, browser/agent runs, wallet operations or paid fallback. The20/hour and50/day limits count provider requests, not app lookups; a no-match lookup can consume two. Separate databases and external clients do not share this budget. Only provider counters are persisted by default; explicitly consented saved results/jobs can retain queries and bounded evidence under the [architecture retention policy](DISCOVERY_ARCHITECTURE.md). No shared raw-snippet cache is created.

TinyFish's [Hobby allowance](https://docs.tinyfish.ai/tinysearch/reference) is limited and can change. The app cannot verify the key's plan or usage elsewhere: the local cap is not a guarantee of zero charges for a paid-plan key. Do not enable billing or top-ups for a free-only installation. HTTP 402/429 stops that source and reports the limit without retrying. Missing credentials, authentication failures and malformed responses preserve available company-page results.

TinyFish searches public company pages, LinkedIn and other public third-party sites. Only explicit personal email addresses on the confirmed company email domain qualify. A public HTTPS source URL is required; local/IP URLs, credentials, unusual ports, account/login routes and query-based redirects are excluded. Tracking parameters are stripped. The source host is not fetched or DNS-validated by this snippet adapter, and no private LinkedIn content, login, scraping session or anti-bot bypass is used. HasData retains its original company-host-only filter.

The independent full name normally must occur in the same untruncated snippet passage as the address. A narrow TinyFish public-LinkedIn-post exception permits a shortened first-name contact reference after a gap only when the snippet separately contains the full name, the author title and post handle match that full name, and the explicit address uses the exact first-initial plus full surname spelling. The original full snippet and author title remain attached; generic directory/post titles alone cannot supply identity. A direct LinkedIn `/in/` person profile can alternatively use an exact full-name owner title, recorded explicitly alongside the snippet; directory/post titles and other people cannot supply this fallback. Compatible address spelling is an additional filter; it never generates an address. An explicitly published first-initial plus truncated surname (at least five surname characters) can qualify only with direct adjacent full-name-to-email association in an untruncated passage. An unrelated address elsewhere in the snippet cannot use this exception. For TinyFish public-site snippets, the compatible forms include an explicitly published first name plus surname initial (for example alexm for Alex Morgan); this is checked against the extracted address, never generated as a candidate. Social @handles are not counted as additional email addresses. Identical repeated Markdown/mailto occurrences are deduplicated; different addresses remain ambiguous and excluded. Complete textual [at]/(at) and [dot]/(dot) separators can be normalized deterministically, with the original published snippet and a normalization label retained in evidence. Missing or masked characters are never reconstructed. Masked addresses, other people and different employer domains remain excluded. HasData retains its prior conservative rules. Off-company email domains, role addresses, ambiguous identities and multi-address snippets are excluded. This conservative filter can miss genuine short local parts. Third-party evidence also has `thirdParty: true` and an explicit unconfirmed-employment notice. Evidence has `provider: "tinyfish"` and `snippet: true`, the source URL and observation timestamp. TinyFish and page evidence stay separate even when their URLs match. Snippet-only results use `search_snippet`, not live-page or mailbox verification. TinyFish URLs are not added to the crawler or counted as checked company pages.

The API accepts `tinyFish: true` through the same authenticated finder service and returns a `tinyFish` checked/matched/requests/issue report. Release controls, domain suppression, finder quotas and cancellation apply before the optional provider call. Search names/domains are disclosed to TinyFish only on selection; see the privacy notice. Search results remain in memory and are not cached in application storage. Crawlee is a scheduler, so it is not reported as an independent email extraction source.

## Local Crawl4AI and sitemap discovery

The crawler follows public same-site links in responsive menus while excluding hidden menu content from contact evidence. Discovered team pages take priority over general contact/about pages. After 18 seconds with eligible page content pending, it stops adding network work and reserves the remaining search deadline for local Markdown extraction. These early stops mark coverage incomplete. Protected email links remain unresolved and produce an explicit limitation.

Set CRAWL4AI_ENABLED=true on the server for Email Finder and any enabled Domain Search. Restart after changes. Use Python with crawl4ai 0.9.2 installed in the active interpreter (python on Windows, python3 elsewhere). Include scripts/crawl4ai_markdown.py when packaging the app. The default Node-only install leaves this option off.

This adapts the Markdown approach from [TrueMemory's AmanCrawl module](https://github.com/amansagarlabs/TrueMemory/blob/9283f32639e9b7481c57fb89d69f13c5ac265dd1/backend/services/crawl4ai_service.py). KnockMail owns all network requests. Email Finder checks one sitemap by default when the homepage has no preferred named link. It compares full names locally with published staff URL paths and prioritizes an exact match within five page attempts. A URL match never qualifies as contact evidence. Domain Search with Crawl4AI enabled checks a sitemap when homepage links leave room. Both use a sitemap declared in robots.txt or /sitemap.xml. Up to eight relevant same-site links can enter the existing queue. XML is never contact evidence. For a sitemap index, the finder can follow one same-origin child, preferring staff directories and skipping nested product about maps. Deeper indexes, compressed files, JavaScript rendering and web-wide search are outside this path.

A persistent local Python worker now serves bounded JSON-line jobs with Crawl4AI DefaultMarkdownGenerator. At most four jobs can be pending, each with an eight-second deadline including queue time. It closes after 60 seconds idle and restarts on a later request or after failure. Cancellation discards the caller's result; a hung worker is terminated and pending requests fall back to available standard results. The child receives no API keys, database settings or account credentials. Page data is not cached by the worker.

Named searches use full-page sections with the owning heading retained. Detached inline fragments are excluded because they can lose the staff member's identity. A name mentioned in another person's biography is insufficient when that biography has a different heading. The original URL and observation time remain attached to evidence.

Crawlee core 4.0.2 selects ranked URL candidates through ephemeral, memory-backed RequestQueue snapshots. Crawlee's default disk storage and automatic network clients are not used. The existing public-DNS pinning, robots checks, request budget, pacing and redirects still govern every HTTP fetch. No Google, Jina, LLM, vector database or browser is required.

JSON-LD extraction accepts explicit Schema.org Person records only when the same object's name exactly matches the requested normalized name and its own email belongs to the confirmed domain. It does not join adjacent people, infer patterns or fetch remote contexts. These sources carry engine=structured_data and remain mailbox unchecked. Organization records can contribute company contacts to domain search. Invalid, hidden and oversized metadata is excluded. Microdata and remote JSON-LD expansion are not implemented.

Bounded process-memory caches store robots directives for five minutes and public navigation URLs for ten minutes, at most 128 entries and 32 KB per entry. No contact results, raw HTML or person query keys are cached. Failed policy fetches are not cached. Cached links are revalidated, suppression/release/identity policy still runs in the shared service, and each actual connection still validates current DNS. Source pages are fetched again to produce current evidence. Restarting clears caches.

Run the Vitest suite with TEST_CRAWL4AI=true to exercise the installed Python integration against synthetic pages.

## Optional Google snippets

The signed-in finder sends a normalized name and confirmed company domain to HasData only when the checkbox is selected and a server-only HASDATA_API_KEY is configured. Leave the value empty to disable it. Use a dedicated free account without paid upgrades. The app cannot check the provider plan or see other clients’ usage.

One [Google SERP Light](https://docs.hasdata.com/apis/google-serp/serp-light) GET runs alongside the existing website lookup with a 6.5-second deadline, no redirects, no retries, a 512,000-byte response cap and at most ten organic results. In addition to finder quotas, the shared SQLite database allows six attempts per fixed 24-hour window from first use. Failures count. This bounds usage to at most 192 attempts over 31 days with a persistent database. Other databases, the Python tutorial and external clients do not share this counter.

Only HTTPS sources on the confirmed host or its www variant qualify. The snippet must contain one explicit address on the exact domain and an independent full name in the same passage. A compatible local part narrows the match. No addresses are generated. Snippet-only candidates use search_snippet and remain mailbox unchecked. A linked page does not count as crawled unless the website crawler separately checked it. Provider failure preserves available website and profile results.

## Website discovery

The first finder increment is implemented at /email-finder. It checks a bounded set of public company pages for a published address beside the requested full name. It runs without an LLM, a paid search provider or a contact database. A search with no matching evidence is a valid outcome.

## Enable the finder

For an isolated local preview, run npm run preview:discovery and open http://localhost:3102/email-finder. It builds the app, initializes a separate data/discovery-preview.sqlite database and opens the login flow. It does not modify the existing waitlist instance. Its generated auth secret lasts for that preview process, so restarting requires logging in again. This preview uses a compiled artifact with development policy for local HTTP.

Set FEATURE_EMAIL_FINDER=true and use public_beta or public release mode. The homepage then shows the public paper-envelope hero with an Open email finder link to /email-finder. The finder remains login protected. A persisted admin release setting takes precedence over ordinary environment modes. Maintenance and private-beta environment pins continue to deny discovery. Waitlist mode denies the finder page and its internal endpoint.

The shared workspace's Better Auth integration requires login. Initialize the existing account tables and use the configured auth secret and origin as described in [operations](OPERATIONS.md). Authentication and the finder flag do not grant private-beta admission.

Production discovery requires an HTTPS APP_ORIGIN and PRIVACY_CONTACT_EMAIL. Keep the site behind the existing release controls until operational launch review is complete. No deployment was performed for this increment.

## Input and results

The finder accepts a full name and a confirmed domain. Manual entry works independently of company search.

With FEATURE_COMPANY_SEARCH=true and the finder enabled, choose Search companies on /email-finder. Find domains sends only a company name through the authenticated POST /api/email-finder companies action. It shares finder quotas and consumes one search. Wikidata receives the company name and matching item IDs. No contact search runs until the user reviews a domain and submits Find email.

Two fixed-host requests within eight seconds check up to five English search hits and their Wikidata claims (4 MB per response). The first eligible website (P856) per recognized organization (direct P31) yields a suggestion. End-dated and deprecated claims are skipped. Domains are normalized, deduplicated and filtered against operator suppression. The source link and lookup time describe Wikidata, not a live website check. Ambiguous, incomplete or outdated listings are possible. No local company index or query history is created.

Only HTTPS root domains are accepted. Credentials, paths, queries, ports, IP literals and local hostnames are rejected. Internationalized domains are converted to ASCII. Name comparisons support Unicode and combining marks. The first extractor returns ASCII email addresses.

A result includes the published address, source URL, nearby text excerpt, observed timestamp and checked timestamp. Syntax, domain mail records and mailbox checks are separate. discoveryMethod is publicly_found and verificationStatus is not_checked. Mail records are checked for the email's actual domain. Null MX is missing. Temporary DNS failures are unknown.

The extractor excludes scripts, templates, comments, hidden elements, navigation, footers, generic role addresses and off-domain addresses. It requires the full name in the same small content section and rejects sections with multiple addresses or multiple person headings. This is conservative association evidence. It cannot establish identity or ownership, and common names and outdated pages still require human review.

Pattern inference, automatic email delivery, a developer API and MCP are unavailable. Optional saved results/background jobs are implemented under explicit consent; contact export remains unavailable. See [Discovery architecture](DISCOVERY_ARCHITECTURE.md). A separately gated [email verifier](VERIFICATION.md) can check a discovered address inline. It preserves the discovery evidence and offers optional mailbox probing only when enabled by the operator and selected by the user.

## Request bounds

| Control | Current limit |
| --- | --- |
| Scheme and port | HTTPS, 443 |
| Destination hosts | Confirmed domain and its www host |
| Search duration | 35 seconds, plus bounded request-body reading; client deadline 38 seconds |
| Individual network request | 4 seconds including DNS |
| Public content pages | 5 |
| Total HTTP requests | 12 including robots and redirects |
| Redirects | 2 per fetched resource |
| Response body | 1 MiB; per-resource network deadline 8 seconds |
| Response encoding | Identity only. Compressed responses are rejected |
| Headers | 16 KiB |
| Name/address candidates | At most 200 examined per page |
| Results | At most 5 |
| Active searches | 2 per Node process |
| Global quota | 12 requests/minute and 200/day |
| Target quota | 6 searches/domain/hour |
| Account quota | 20 requests/account/hour |
| Trusted proxy IP quota | 20 requests/IP/hour when configured |

robots.txt is checked for KnockMailBot before content requests and redirect destinations. Missing robots files permit access. Fetch failures, access denials and disallowed paths deny access. Requests are paced at least one second apart per origin within a search. Declared crawl delays up to five seconds are honored. Larger delays cause the search to skip that origin.

Every DNS answer must be public. Loopback, private, link-local, metadata, reserved, mapped and non-global IPv6 addresses are rejected. The HTTPS connection uses a checked IP directly, with the original hostname retained for SNI, Host and certificate verification. DNS and URL rules are rechecked for redirects. TLS verification remains enabled. These controls follow the [OWASP SSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) and [Node.js HTTPS interface](https://nodejs.org/api/https.html).

Shared service policy lives in src/server/discovery/service.ts. Adapters must pass a server-validated user ID and the effective release config. The internal web endpoint adds origin checks, bounded JSON input and session validation. Future adapters must authenticate before calling the same service.

## Data and operational limits

By default, search queries, raw pages and discovery results are held in memory for the request and returned to the browser, without application history or contact logging. Operator-enabled persistence requires an explicit unchecked user opt-in and bounded retention; background jobs require separate consent and use owner-scoped saved snapshots. Raw pages are not stored. See [Discovery architecture](DISCOVERY_ARCHITECTURE.md) for retained fields, expiry, suppression and deletion. Account data remains governed by the account system. Quota counters contain keyed hashes of account IDs, domains and optionally trusted IPs. Counters expire within 24 hours and later signup/search attempts remove expired rows.

DISCOVERY_BLOCKED_DOMAINS accepts comma-separated domains. Their subdomains are included. Restart after changing this operator suppression list. A person can report an outdated public source to the configured privacy contact. Optional retained records can be reviewed and deleted at /discovery-history. Operator-managed persistent domain/person/email suppression removes matching retained evidence and gates future discovery; see the architecture document.

This increment targets a single Node deployment with the existing SQLite volume. Independent replicas with independent disks do not share quotas. It does not crawl social networks, solve CAPTCHAs, execute JavaScript, log in to company websites or follow arbitrary off-site links. Sites that require compression, JavaScript, slow crawl delays or deeper navigation can return no result or an unavailable response.

## Verification

The reviewed corpus consists of synthetic company pages and addresses under reserved example domains. Unit tests cover name association, wrong-person cards, entities, Unicode, robots, missing evidence, actual email-domain MX checks, null MX, cancellation, policy, quotas, mixed DNS answers, rebinding, private redirects, oversized/compressed bodies and persistent account requirements.

Run npm test, npm run typecheck and npm run lint. Run npm run test:e2e:discovery for the authenticated browser flow and npm run test:e2e for the waitlist/public-page regressions. They use separate build caches and test databases. On Windows, KNOCKMAIL_COMPILED_TESTS=true builds and serves the test artifact to avoid intermittent Turbopack development-manifest locks. This compiled test server uses development policy for its local HTTP origin. Production policy is separately covered by configuration tests.

Browser success cards use clearly synthetic evidence fixtures. They are not claims about live people or measured discovery accuracy. No precision, recall or mailbox-delivery claims have been established.

Added dependencies are parse5 8.1.1, ipaddr.js 2.5.0 and robots-parser 3.1.2, all reporting MIT licenses in their installed package metadata. Exact transitive versions are recorded in pnpm-lock.yaml. Existing dependency notices remain applicable.

## Finder coverage update

Finder follows visible navigation and footer links up to two levels, prioritizing exact name links within five attempts. Navigation and footer addresses remain excluded. Coverage reports attempted and checked pages and flags incomplete searches. 110 unit tests, four finder browser tests, lint and typecheck passed. Live coverage varies. Next step is evaluation on an authorized corpus.

## Public profile search

Optional public profile search sends the name to GitHub and GitLab in parallel with the company crawl. Up to three profile details per service are checked within 5.5 seconds each. Only exact normalized full names and exact company email domains qualify. Profiles are self-reported and do not prove identity or deliverability. Partial failures preserve evidence. GitHub returned 200 and GitLab returned 403 for anonymous synthetic searches. Set DISCOVERY_GITLAB_TOKEN in the server environment for authorized GitLab API access and restart. Authenticated GitLab access and real-world recall remain unverified. 112 unit tests, four finder browser checks, lint and the compiled build passed. Next evaluate coverage on authorized examples.
