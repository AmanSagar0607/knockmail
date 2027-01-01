# KnockMail independent search: living project document

2027-01-01 importer check: label batches increased to 2,000 rows and reference lookups restricted to directly classified humans. Fresh isolated 7,000-row real Wikidata slice indexed 1,309 entities (1,240 people, 69 organizations); split resume reused labels with zero scanned label bytes. Baseline and optimized entity documents matched. Resolved occupations 64, employers 9, company domains 62. Search timings and single-run comparison limits are in docs/SEARCH_BACKEND.md. See [benchmark details](docs/SEARCH_BACKEND.md).

100k real benchmark: statement reuse added for importer label lookup and per-batch writes. Official 2026-12-29 Wikidata 1.5 GiB compressed prefix, 633,307 reduced real rows. Fresh isolated SQLite imported 62,474 records from first 200,000 rows in 56.51 s including label scan, then 49,147 from the next 200,000 in 19.31 s with labels reused and zero label bytes scanned. Total 111,621 entities, 106,487 people and 5,134 organizations. Resolved roles 11,713, employers 2,161, company domains 3,862. Search timings, limitations and procedure are in docs/SEARCH_BACKEND.md. See [benchmark and operation](docs/SEARCH_BACKEND.md).

Label scans now checkpoint into the search database and are reused for the same immutable snapshot. A fresh isolated real Wikidata prefix indexed 17,059 entities from 50,718 rows; the resumed run scanned zero label bytes. Cache entries expire after 30 days. See [search backend](docs/SEARCH_BACKEND.md).

Live SearXNG returned web links through the TrueMemory CLI in a temporary local Docker test. The test container was removed.

Status: **first real backend slice implemented and tested locally**. Updated 2026-12-31. See [backend operation and evidence](docs/SEARCH_BACKEND.md). Advanced search and its UI remain planned.

This root-level document is the project-wide record requested by the user. It consolidates three supplied proposals for an independent people and company search engine. Future implementation changes must update its status, decisions, measured checks and next step. Existing product truth remains in [handoff](docs/agents/HANDOFF.md), [architecture](docs/ARCHITECTURE.md) and [requirements](docs/PRD.md).

## 1. Immediate deliverable and current product

The user first requested this root document and a code push, then explicitly requested real backend implementation instead of more UI work. The existing email finder, domain search, verification, opt-in sources and local crawling remain the working product. The first persistent people/company keyword index and internal authenticated endpoints now work with operator-ingested Wikidata records. Semantic search, natural-language interpretation, large-scale coverage, new search UI and a public developer API remain future work.

Repository components available for a later audit include Next.js/React/TypeScript, Base UI/Nova, Zod, SQLite-backed auth/retention/quotas, Crawlee scheduling, the persistent Crawl4AI conversion worker, deterministic extraction, source evidence and optional TinyFish/Bluesky/developer-profile adapters. Existing bounded contact-search responses are not a licensed reusable people index. The new backend adds a separate SQLite FTS5 index, source adapter, leased worker, suppression and authenticated search routes. This is still an initial inventory, not a completed large-scale architecture assessment.

## 2. Objective and boundaries

Build a provider-independent, self-hostable professional people/company search experience with real permitted records. Search and discovery are the scope; CRM, outbound campaigns, billing and sales automation are excluded. Software openness does not imply free hosting, free licensed data or unrestricted reuse.

Proposed query modes: keyword, Boolean, validated structured filters, natural language, semantic retrieval and similar-profile search. A dedicated results interface should support People/Companies tabs, visible filters, suggestions, sorting, cursor pagination, source links, freshness and actual result counts. Recent searches require an explicit storage/privacy decision rather than silently retaining names or queries.

Personal contact details and sensitive attributes stay outside the initial independent-search corpus. The existing email finder can remain a separate enrichment flow governed by its current consent and evidence rules.

## 3. Architectural direction to evaluate

```mermaid
flowchart TD
  UI[Search interface / future API] --> Parse[Deterministic query parser + validated filters]
  Parse --> Index[Indexed search adapter]
  Parse --> Live[Optional bounded live discovery]
  Index --> Results[Deduplicated ranked results + source and freshness]
  Live --> Results
  Sources[Permitted datasets / company pages / APIs] --> Ingest[Ingest / normalize / resolve / provenance]
  Live --> Rights[Storage rights and suppression gate]
  Rights --> Ingest
  Ingest --> Store[Canonical records]
  Store --> Index
  Remove[Correction / removal / opt-out] --> Store
  Remove --> Index
  Remove --> Rights
```

The initial indexed response must not wait for external providers. Live discovery must use deadlines, cancellation, concurrency limits, backpressure and partial-source states. Results may be cached or indexed only when source terms permit. Removed/suppressed entities must not be reintroduced by refresh or reindex jobs.

Use deterministic extraction and parsing first. An optional configurable model may interpret complex text into a validated allowlisted query structure. Models must never supply executable SQL or unrestricted search instructions. Core keyword/filter search must work when a model/provider is unavailable.

## 4. Canonical data and ingestion requirements

| Proposed record | Required design concerns |
| --- | --- |
| Person / company | Stable internal identifier; no invented fields; correction and suppression state. |
| Employment / skills / professional location | Attribution, effective/observed dates, uncertainty and source-specific use constraints. |
| Public profile / source | Canonical URL, source identifier, collection time, allowed uses, expiry/refresh policy. |
| Field provenance | Source URL, observed time, extraction method; evidence-based confidence only where meaningful. |
| Search document | Versioned projection, searchable/filterable fields, index version and source eligibility. |
| Crawl / index job | State, bounded retry policy, deadlines, deduplication, failure details and deletion propagation. |

Proposed ingestion: discovery → policy/robots/access validation → bounded fetch → structured/JSON-LD extraction → normalization → entity resolution → rights/suppression checks → incremental indexing → scheduled refresh. AI is optional fallback extraction. Same-name people must not be merged without sufficient evidence. Source content must be treated as untrusted input.

## 5. Source adapter inventory to research

| Candidate | Questions before enabling |
| --- | --- |
| Public company/team/leadership pages and portfolios | Access policy, robots, site-specific reuse, refresh cost and provenance. |
| Conference speaker directories | Licence, attribution, permitted professional fields and retention. |
| Common Crawl | Collection coverage, record-age selection, processing cost and underlying content rights. Archive availability alone does not grant unrestricted redistribution. |
| Permitted GitHub API data | Current API terms, rate limits, permitted storage/use and deletion handling. |
| Open datasets / business registries | Actual licence, jurisdiction, redistribution, updates and correction obligations. |
| User-contributed datasets | Contributor rights, import validation, provenance and removal mechanisms. |
| Optional search / licensed people providers | BYO keys, cost ceilings, cache/storage/export rights and graceful failure. |

Each adapter needs a source inventory entry recording reviewed terms URL/date, eligibility, allowed fields/uses, quotas, observed coverage, freshness and cost. No authentication, CAPTCHA, rate-limit or access-control bypass is permitted. Legal/terms conclusions remain to be verified for the specific sources before ingestion.

## 6. Search infrastructure decision record

The supplied stack is a proposal, not a dependency-install instruction or a measured benchmark. Evaluate PostgreSQL full text, pg_trgm, pgvector, Typesense, Meilisearch, OpenSearch, Lucene, Tantivy and Quickwit against the same labelled corpus/workload. Compare p50/p95/p99 retrieval/filtering, ingestion throughput, memory, disk, facets, typo tolerance, hybrid retrieval, operations and total cost.

Start with the simplest appropriate engine and an adapter abstraction. PostgreSQL/Typesense/Redis/BullMQ/object storage/OpenTelemetry are candidates; the first backend uses the existing SQLite FTS5 capability for a small local corpus. No additional database/search/cache service has been installed or deployed; comparative evaluation of the other candidates is pending. Python or Rust workers require a measured bottleneck before introduction. Keep the existing stack working during incremental migration.

Ranking should combine lexical/title/skill relevance, source quality, freshness, completeness and entity evidence. Exact matches and unknown fields must remain explainable. ANN retrieval may be considered for semantic candidates; do not scan every vector or call a model per result.

## 7. Performance and scale targets — unmeasured

| Workload | Proposed target |
| --- | --- |
| Cached server processing | Under 50 ms |
| Indexed keyword | p95 under 100 ms |
| Structured filters | p95 under 200 ms |
| Hybrid retrieval | p95 under 500 ms |
| Interpreted query | First useful results around 1 second where practical |

Report network, queue, parser/model, database, retrieval and rendering time separately. Benchmark declared corpus size, hardware, concurrency, warm/cold cache, data distribution and percentiles. These targets are not current product guarantees.

Evaluate 10k, 100k, 1m, 10m, 100m and 1b record stages only with explicit storage/index/refresh and operating-cost models. Synthetic development/load data must be labelled and excluded from public profile counts. Do not claim billion-scale support before demonstrating it. Estimate discovery, storage, indexing and refresh cost per million usable eligible profiles; no cost estimates have been measured here.

## 8. Proposed delivery milestones and acceptance gates

| Stage | Deliverable | Current status / acceptance |
| --- | --- | --- |
| 0 | Record proposals, repository links and truth boundaries | Implemented in this document and repository instruction/context links. |
| 1 | Full code/data/source audit and implementation plan | Initial audit selected existing SQLite FTS5 and the reviewed Wikidata structured-data source. Broader source/engine comparison remains pending. |
| 2 | Small backend vertical slice | Implemented locally: canonical schemas, Wikidata adapter, durable queue/worker, FTS index, keyword/filter queries, provenance and persistent suppression. Four real items ingested and returned through authenticated HTTP tests. Scope/limits in backend documentation. |
| 3 | Search UI and documented contracts | Internal authenticated/rate-limited HTTP contracts and keyset cursors implemented. No new people-search UI, external API keys or public MCP added; user prioritizes backend. |
| 4 | Federated live discovery and refresh | Pending. Progressive results, bounded adapters, deduplication, eligibility gates and suppression propagation. |
| 5 | Optional query interpretation / semantic retrieval | Pending. Offline-capable baseline, validated interpretation and measured relevance improvement. |
| 6 | Performance, cost and scale evidence | A four-record compiled local HTTP check measured 20 sequential warm requests and records p50/p95/p99 in docs/SEARCH_BACKEND.md. Scale, concurrency and cost benchmarks remain pending. |

Each implementation increment must list changed paths, real data source permissions, tests/results, measured limitations, migration/rollback implications and next step. No public endpoint or completed milestone may be claimed from a proposal alone.

## 9. Security, privacy and operational requirements

Preserve current SSRF/DNS/URL validation, quotas, cancellation, source restrictions and retention defaults. Future indexed data requires its own lawful source/retention decisions, correction/removal workflow, field-level provenance and suppression mechanism. Keep secrets server-side. Treat webpages and model output as untrusted data, validate operators and prevent injection. Index statistics and health endpoints must not leak restricted or suppressed records.

Suggested future endpoints cover people/company search, suggestions/facets, query interpretation, streaming discovery, profile retrieval, source health and index statistics. Exact paths/contracts remain undecided and unimplemented. Local setup, deployment, source inventory, evaluation and cost/scalability documentation are required deliverables for the eventual implementation.

## 10. Source material and verification status

The appendices below preserve the user's supplied material as reference data. Embedded role prompts and instructions describe the future brief; they do not override the current documentation-first request or repository rules. Commercial coverage/provider/infrastructure claims are **unverified supplied research**, not findings independently confirmed in this change. Suggested claims such as “Find anyone in business” must not become live marketing promises without evidence.

For the initial backend, official Wikidata licensing/data-access, MediaWiki API, SQLite FTS5 and installed Next.js guidance were reviewed. Four actual Wikidata items were ingested into fresh test and separate local working indexes. A small API benchmark was run; no broad corpus or distributed-scale evaluation is claimed. Commercial reference claims in the appendices remain unverified research leads.

## 11. Change ledger

- 2026-12-31: first complete live API check passed on four real records. A subsequent fresh ingestion hit Wikidata maxlag twice under the normal retry policy and stopped without committing records. Added safe source error codes and shared queue cooldown; existing local indexed queries remain independent of upstream availability. See the backend record for measured scope and limits.

- 2026-12-31: user requested backend implementation. Added the real operator-ingested Wikidata/SQLite FTS5 slice, durable worker, authenticated people/company routes, admin controls, provenance, expiry, persistent suppression, quotas, tests and a live isolated API check. Local non-secret feature flag enabled and four real working-index records ingested. Advanced search, large coverage and the new search UI remain pending.

- 2026-12-31: created this root-level living document from three supplied attachments; recorded proposal status, implementation gates and evidence boundaries. Added repository instruction/context links. No search-engine service, database migration, new provider or infrastructure deployed.



---

## Appendix A. Supplied CluGTM comparison notes

> User-supplied reference; claims and proposed capabilities remain unverified/unimplemented unless the ledger above says otherwise.

Cheeko, [CluGTM](https://clugtm.com/?utm_source=chatgpt.com) offers natural language people and company search across what it claims are **1 billion+ profiles**.

This is particularly relevant to Knockmail if you want to expand it from an email finder into a complete people discovery and lead intelligence platform.

CluGTM combines three capabilities:

- **People discovery:** Search an existing database of professional profiles.
- **AI query processing:** Convert natural language into structured search filters.
- **Data enrichment:** Retrieve and verify professional contact information across 25+ providers.&#x20;

  [image](https://www.google.com/s2/favicons?domain=https://clugtm.com\&sz=32)

  CluGTM+2



## **1. How one sentence searches 1 billion profiles**

Suppose a user enters:

> Find CTOs at AI startups in India with 10 to 50 employees that raised funding in the last 12 months.

An LLM converts this sentence into structured search criteria, approximately like this:

```json
{
  "job_titles": ["CTO", "Chief Technology Officer"],
  "industry": ["Artificial Intelligence"],
  "location": ["India"],
  "company_size": {
    "min": 10,
    "max": 50
  },
  "funding": {
    "within_months": 12
  }
}
```

A search engine executes those filters against indexed records. AI does not need to read a billion profiles individually.

## **2. Where does CluGTM get 1 billion profiles?**

I found the actual answer in their official documentation.

**CluGTM does not own a database of 1 billion people. It does not operate its own web crawler.** It uses contracted external data providers, with Crustdata powering its people and company search.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://clugtm.com\&sz=32)

CluGTM+1



| Data provider                                                      | Purpose                        |
| ------------------------------------------------------------------ | ------------------------------ |
| [Crustdata](https://crustdata.com/?utm_source=chatgpt.com)         | People and company discovery   |
| [Wiza](https://wiza.co/?utm_source=chatgpt.com)                    | Profile and contact enrichment |
| [Hunter](https://hunter.io/?utm_source=chatgpt.com)                | Domain and email discovery     |
| [Findymail](https://www.findymail.com/?utm_source=chatgpt.com)     | Professional email discovery   |
| [Prospeo](https://prospeo.io/?utm_source=chatgpt.com)              | Contact enrichment             |
| [LeadMagic](https://leadmagic.io/?utm_source=chatgpt.com)          | Contact discovery              |
| [Icypeas](https://www.icypeas.com/?utm_source=chatgpt.com)         | Email discovery                |
| [Anymailfinder](https://anymailfinder.com/?utm_source=chatgpt.com) | Work email lookup              |
| [Emailable](https://emailable.com/?utm_source=chatgpt.com)         | Email verification             |

CluGTM has nine directly contracted providers, with access to over 25 underlying sources through those providers.

Source: [CluGTM's official data sources disclosure](https://clugtm.com/data-sources?utm_source=chatgpt.com).

## **3. CluGTM system architecture**

User input

**Find founders of AI companies in India**

**AI query parser**

OpenAI / Anthropic via OpenRouterNatural language → structured filters

**People Search API**

Crustdata · 1B+ advertised profile coverage

**Matching profiles**

Name, title, company, location, profile URL

Waterfall enrichment

Wiza

Hunter

Prospeo

Findymail

LeadMagic

Icypeas

Try providers until a usable result is found

**Email verification**

Syntax, DNS and mailbox checks

**Enriched lead results**

Search, filter, save, export or sync

This is a reconstruction based on their disclosed providers and API documentation, not their private source code.

## **4. Their actual technology stack**

Interestingly, CluGTM also publicly discloses its infrastructure.

| Technology         | Purpose                |
| ------------------ | ---------------------- |
| Railway            | Backend API hosting    |
| Vercel             | Marketing website      |
| Neon PostgreSQL    | Application database   |
| Temporal Cloud     | Workflow orchestration |
| Azure Blob Storage | Files and exports      |
| Clerk              | Authentication         |
| OpenRouter         | AI model gateway       |
| OpenAI             | AI processing          |
| Anthropic          | AI processing          |
| Stripe             | Billing                |
| PostHog            | Analytics              |
| Sentry             | Error monitoring       |

[image](https://www.google.com/s2/favicons?domain=https://clugtm.com\&sz=32)

CluGTM

## **5. How does Crustdata obtain its data?**

Crustdata says it indexes publicly available web information and resolves different references to the same individual into a unified profile.

Its system uses entity resolution models, embeddings, GLiNER and custom matching pipelines. It provides both indexed search and live web retrieval.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://crustdata.com\&sz=32)

Crustdata+1



1

**Public web information**

Professional profiles, company websites, directories, publications

2

**Data extraction**

Extract names, employers, job titles and professional attributes

3

**Entity resolution**

Identify duplicate records referring to the same person

4

**Data normalization**

Standardize company names, titles, industries and locations

5

**Search indexing**

Make structured profile records searchable

6

**Data refresh**

Update employment changes and outdated information

## **6. How I would implement this in Knockmail**

You can build a similar experience without owning a billion records.

| Component                     | Suggested technology               |
| ----------------------------- | ---------------------------------- |
| Natural language search       | LLM with structured output and Zod |
| People discovery              | Crustdata or People Data Labs      |
| Independent web discovery     | Exa, Tavily, Common Crawl          |
| Application database          | PostgreSQL                         |
| Semantic search               | pgvector                           |
| Large scale structured search | OpenSearch                         |
| Background jobs               | BullMQ or Temporal                 |
| Caching                       | Redis                              |
| Email verification            | DNS, MX and mailbox validation     |
| Frontend                      | Existing Next.js application       |
| Provider integrations         | Modular TypeScript adapters        |

### **Try how the search would look**

## **Knockmail Discover**

Concept

Find CTOs at AI startups in India with 10 to 50 employees

Interpret search query Example structured filters

Job title

Location

Industry

Employees

&#x20;Copy search filtersInteractive prototype only. No live profile database connected.

## **7. Can you build it completely free and open source?**

The software can be open source. The underlying data is the expensive part.

| Approach                | Cost                       | Coverage               |
| ----------------------- | -------------------------- | ---------------------- |
| Public company websites | Low                        | Limited                |
| Common Crawl            | Free data, paid processing | Broad but unstructured |
| Search engine APIs      | Usage based                | Broad                  |
| Licensed people APIs    | Paid                       | Large and structured   |
| Your own web index      | High infrastructure cost   | Depends on investment  |
| Hybrid approach         | Controlled                 | Expandable             |

You would also need to verify data storage, redistribution and commercial usage rights, respect source access restrictions, and implement deletion and opt-out mechanisms.

## **8. Resources worth reverse engineering**

**Crustdata People Search API**

Understand large scale professional profile discovery.

[Explore API](https://crustdata.com/apis/people-search?utm_source=chatgpt.com)

**CluGTM People Finder API**

Understand filters, pagination, company matching and enrichment handoffs.

[Explore API](https://docs.clugtm.com/api-reference-v2/people-search?utm_source=chatgpt.com)

**Common Crawl**

Public web archive for building an independent data pipeline.

[Explore dataset](https://commoncrawl.org/?utm_source=chatgpt.com)

**People Data Labs**

Alternative professional data infrastructure.

[Explore GitHub](https://github.com/peopledatalabs/openAPI-specifications?utm_source=chatgpt.com)

## **My recommendation for Knockmail**

Since you are building Knockmail independently as an open source product, start with a provider independent architecture and three core features:

- **Discover:** Find people and companies using natural language.
- **Enrich:** Discover professional emails from permitted sources.
- **Verify:** Validate contact information and display confidence, source and freshness.

Support bring your own API keys initially. Build an independent, permission compliant data index gradually.

The biggest technical challenge is not making AI understand a search sentence. It is acquiring accurate, fresh, legally usable professional data at scale. That is where Knockmail's long term competitive advantage could be.


---

## Appendix B. Supplied independent search implementation brief

> User-supplied reference; claims and proposed capabilities remain unverified/unimplemented unless the ledger above says otherwise.

Act as a principal search engine architect, distributed systems engineer, data infrastructure engineer and senior product engineer.

You are working inside my existing open source project:

https://github.com/AmanSagar0607/knockmail

Your mission is to design and implement an independent, extremely fast, scalable people and company search engine inspired by the search experience of CluGTM, Crustdata, Apollo, Exa, Google and LinkedIn.

The immediate scope is **search and data discovery only**. Do not introduce unrelated CRM, outreach, email campaigns, billing or sales automation features.

## 1. Audit the existing project

Before implementing anything:

- Inspect the complete repository, architecture, dependencies, database, APIs and existing UI.
- Identify reusable components and infrastructure.
- Preserve existing working functionality.
- Follow existing AGENTS.md and engineering conventions.
- Research current search infrastructure, public data sources, open source alternatives and applicable API usage restrictions.
- Document architectural decisions and tradeoffs.
- Avoid unnecessary dependencies, infrastructure costs and rewrites.

## 2. Product objective

Build a search engine that allows users to discover publicly available professional profiles and companies using:

- Natural language queries
- Traditional keyword search
- Boolean search
- Advanced structured filters
- Semantic search
- Similar profile discovery
- Company and domain search

Example queries:

- Find React developers in Bangalore.
- Find founders of AI startups in India.
- Find engineering managers at SaaS companies.
- Find CTOs at companies with fewer than 50 employees.
- Find open source developers working with Rust.
- Find founders building AI infrastructure products.

The experience must feel like a dedicated search engine, not an AI chatbot.

## 3. Independent data architecture

Build Knockmail's own searchable professional data index.

Do not make the core search functionality dependent on a single commercial provider.

Implement a pluggable source adapter architecture supporting:

- Common Crawl datasets
- Public company websites
- Public team and leadership pages
- Public professional portfolios
- Public conference speaker directories
- Permitted GitHub API data
- Openly licensed datasets
- Public business registries where reuse is permitted
- User contributed datasets
- Optional search API providers
- Optional licensed people data providers

Evaluate each source for coverage, data quality, licensing, permitted usage, extraction cost and freshness.

Do not assume that publicly visible information is automatically permitted for unrestricted collection or redistribution.

Do not bypass authentication, CAPTCHAs, rate limits, access restrictions or platform protections.

## 4. Data ingestion engine

Implement an asynchronous ingestion pipeline with:

- Source discovery
- Scheduled crawling of permitted sources
- URL frontier management
- Domain specific rate limiting
- Content extraction
- Structured data extraction
- Schema.org and JSON-LD parsing
- Professional entity extraction
- Company extraction
- Field normalization
- Duplicate detection
- Entity resolution
- Incremental indexing
- Data freshness management
- Retry queues
- Failure recovery
- Source provenance
- Deletion and opt-out handling

Prefer deterministic extraction techniques before using AI models.

Use AI extraction only when conventional parsers cannot reliably identify structured information.

Never fabricate missing fields.

## 5. Unified data model

Design canonical schemas for:

- People
- Companies
- Employment history
- Professional skills
- Professional locations
- Public profile references
- Data sources
- Field provenance
- Search documents
- Indexing jobs
- Crawl jobs

Each entity should have a stable internal identifier.

Track source URLs, collection timestamps, last verification timestamps, extraction methods and field level confidence where meaningful.

Keep personal contact details and sensitive personal attributes outside the initial search scope.

## 6. Search infrastructure

Evaluate the following technologies before choosing the most suitable implementation:

- PostgreSQL full text search
- PostgreSQL pg_trgm
- pgvector
- Typesense
- Meilisearch
- OpenSearch
- Apache Lucene
- Tantivy
- Quickwit

Compare them based on:

- Query latency
- Indexing throughput
- Memory consumption
- Disk usage
- Horizontal scalability
- Filtering performance
- Faceted search
- Typo tolerance
- Hybrid search support
- Deployment complexity
- Infrastructure cost

Start with infrastructure appropriate for the current project and expected dataset size.

Do not deploy an unnecessarily complex distributed cluster for a small initial dataset.

Introduce a search engine abstraction so the underlying implementation can evolve without rewriting the application.

## 7. Intelligent query engine

Implement a hybrid query understanding system.

For simple searches:

- Use deterministic parsing.
- Detect keywords and structured filters.
- Avoid unnecessary LLM calls.

For complex natural language searches:

- Use a lightweight configurable LLM.
- Generate validated structured search queries.
- Extract job titles, skills, industries, companies, locations and employment criteria.
- Expand relevant synonyms.
- Normalize equivalent job titles.
- Validate all generated filters.
- Reject unsupported or unsafe query operators.

Never execute arbitrary SQL or search engine instructions generated directly by an LLM.

The search engine must continue functioning when AI providers are unavailable.

## 8. Hybrid search and ranking

Support:

- Inverted index search
- Full text search
- Structured metadata filtering
- Semantic vector search where useful
- Hybrid ranking
- Prefix matching
- Typo tolerance
- Faceted filtering
- Query expansion
- Cursor based pagination

Rank results according to:

- Query relevance
- Exact keyword matches
- Professional title matches
- Skill matches
- Entity confidence
- Source reliability
- Data freshness
- Profile completeness

Use efficient candidate retrieval and reranking.

Do not perform vector similarity search against every record for every query.

Do not require an LLM to rank every search result.

## 9. Federated and live discovery

Implement two complementary search execution paths.

**Indexed Search**

Search Knockmail's existing index immediately and return relevant results.

**Live Discovery**

Search permitted external sources in parallel when existing coverage is insufficient.

Live discovery must:

- Execute source adapters concurrently.
- Use strict request timeouts.
- Stream results progressively.
- Normalize results into the canonical schema.
- Remove duplicates across providers.
- Cache permitted results.
- Schedule eligible records for indexing.
- Handle unavailable providers gracefully.

Never block the initial indexed search while waiting for external providers.

Respect source licensing before storing or redistributing discovered records.

## 10. Performance requirements

Treat these as engineering targets to benchmark, not guaranteed marketing claims:

- Cached search: under 50 ms server processing.
- Indexed keyword search: p95 under 100 ms.
- Structured filtering: p95 under 200 ms.
- Hybrid search: p95 under 500 ms.
- Natural language search: first useful results within 1 second where practical.

Measure network time, AI processing time, database time and search execution separately.

Implement:

- Connection pooling
- Request deduplication
- Query caching
- Parallel execution
- Request cancellation
- Efficient indexes
- Batch ingestion
- Backpressure
- Resource limits
- Load testing
- Performance regression tests

Report measured p50, p95 and p99 latency.

## 11. Long term scalability

Design the architecture to evolve through:

- 10,000 profiles
- 100,000 profiles
- 1 million profiles
- 10 million profiles
- 100 million profiles
- 1 billion profiles

At each stage, evaluate storage requirements, index size, memory requirements, ingestion throughput, refresh costs and search latency.

Do not claim billion scale capacity until it has been demonstrated.

Never generate fake records to inflate the public profile count.

Synthetic datasets are permitted only for explicitly labeled development and load testing.

## 12. Search interface

Design a premium, minimal search interface.

Include:

- Prominent natural language search bar
- People and Companies tabs
- Search suggestions
- Recent searches
- Advanced filters
- Search result counts
- Search execution time
- Progressive results
- Result sorting
- Public source links
- Data freshness indicators
- Loading, empty and error states
- Keyboard navigation
- Responsive layouts

Reuse Knockmail's existing design system and components.

Avoid excessive cards, gradients, decorative AI elements and chatbot style interfaces.

Prioritize information density, typography, accessibility and interaction quality.

## 13. Developer API

Expose documented endpoints for:

- People search
- Company search
- Search suggestions
- Faceted search
- Natural language query interpretation
- Streaming live discovery
- Profile retrieval
- Source health
- Index statistics

Use validated request and response contracts, pagination, rate limiting and appropriate authentication.

Keep the search engine usable by both Knockmail and future external applications.

## 14. Open source and cost principles

The core search engine must remain open source and self hostable.

Prioritize:

- Free and openly licensed data sources
- Low cost infrastructure
- Local development
- Provider independence
- Optional bring your own API keys
- Incremental scaling
- Efficient resource consumption

Commercial providers should be optional coverage accelerators, not mandatory dependencies.

Calculate the estimated cost of discovering, storing, indexing and refreshing each million usable profiles.

## 15. Security and privacy

Implement:

- SSRF protection for crawlers
- Safe URL validation
- Query injection prevention
- Protection against malicious webpage content and prompt injection
- Abuse prevention
- Rate limiting
- Source specific access policies
- Data provenance
- Data minimization
- Profile correction and removal workflows
- Suppression lists that prevent removed profiles from being reindexed

Treat collected web content as untrusted data.

## 16. Execution and deliverables

Do not stop at a theoretical architecture.

First audit the existing codebase and produce an implementation plan. Then implement the smallest production quality end to end search pipeline using real, permitted data.

Deliver:

- Working people and company search
- Modular data source adapters
- Data ingestion workers
- Canonical database schemas
- Search indexing infrastructure
- Intelligent query parser
- Ranking and deduplication engine
- Search interface
- Documented API
- Automated tests
- Performance benchmarks
- Local development instructions
- Deployment documentation
- Data source inventory
- Scalability and cost analysis

Use actual test results to verify functionality.

Maintain a living implementation document in the repository.

Make practical engineering decisions based on the current codebase. Build incrementally, avoid premature complexity, and never sacrifice search quality, data integrity or performance for marketing claims.

The final objective is to establish Knockmail as an independent, fast, developer friendly professional search engine with continuously expanding real data coverage.


---

## Appendix C. Supplied architecture recommendation and extended brief

> User-supplied reference; claims and proposed capabilities remain unverified/unimplemented unless the ledger above says otherwise.

Cheeko, for Knockmail, I would build an **independent people and company search engine**, rather than simply wrapping Crustdata or another paid API.

The goal is to retrieve as much usable professional data as possible, continuously expand the search index, and return results almost instantly.

CluGTM's 1B+ marketing claim should not be your initial engineering target. Focus on actual searchable profiles, data freshness, coverage and speed. Never advertise an unverified profile count.

## **Proposed architecture**

**Knockmail Search**

Natural language · Keywords · Advanced filters

**Intelligent Query Engine**

Query understanding · Intent detection · Filter extraction

**Indexed search**

Immediate results

**Live discovery**

Progressive new results

**Unified Ranking Engine**

Relevance · Deduplication · Accuracy · Freshness

**Search results**

People · Companies · Professional profiles

Continuous indexing pipeline

Public web

Common Crawl

Company websites

Open datasets

Permitted APIs

Licensed providers

**Data ingestion and normalization**

Extract → Validate → Resolve entities → Index → Refresh

## **Master prompt for your Knockmail coding agent**

Give this directly to Codex, Claude Code or whichever coding agent is working inside your repository.

Act as a principal search engine architect, distributed systems engineer, data infrastructure engineer and senior product engineer.

You are working inside my existing open source project:

[https://github.com/AmanSagar0607/knockmail](https://github.com/AmanSagar0607/knockmail)

Your mission is to design and implement an independent, extremely fast, scalable people and company search engine inspired by the search experience of CluGTM, Crustdata, Apollo, Exa, Google and LinkedIn.

The immediate scope is **search and data discovery only**. Do not introduce unrelated CRM, outreach, email campaigns, billing or sales automation features.

## 1. Audit the existing project

Before implementing anything:

- Inspect the complete repository, architecture, dependencies, database, APIs and existing UI.
- Identify reusable components and infrastructure.
- Preserve existing working functionality.
- Follow existing AGENTS.md and engineering conventions.
- Research current search infrastructure, public data sources, open source alternatives and applicable API usage restrictions.
- Document architectural decisions and tradeoffs.
- Avoid unnecessary dependencies, infrastructure costs and rewrites.

## 2. Product objective

Build a search engine that allows users to discover publicly available professional profiles and companies using:

- Natural language queries
- Traditional keyword search
- Boolean search
- Advanced structured filters
- Semantic search
- Similar profile discovery
- Company and domain search

Example queries:

- Find React developers in Bangalore.
- Find founders of AI startups in India.
- Find engineering managers at SaaS companies.
- Find CTOs at companies with fewer than 50 employees.
- Find open source developers working with Rust.
- Find founders building AI infrastructure products.

The experience must feel like a dedicated search engine, not an AI chatbot.

## 3. Independent data architecture

Build Knockmail's own searchable professional data index.

Do not make the core search functionality dependent on a single commercial provider.

Implement a pluggable source adapter architecture supporting:

- Common Crawl datasets
- Public company websites
- Public team and leadership pages
- Public professional portfolios
- Public conference speaker directories
- Permitted GitHub API data
- Openly licensed datasets
- Public business registries where reuse is permitted
- User contributed datasets
- Optional search API providers
- Optional licensed people data providers

Evaluate each source for coverage, data quality, licensing, permitted usage, extraction cost and freshness.

Do not assume that publicly visible information is automatically permitted for unrestricted collection or redistribution.

Do not bypass authentication, CAPTCHAs, rate limits, access restrictions or platform protections.

## 4. Data ingestion engine

Implement an asynchronous ingestion pipeline with:

- Source discovery
- Scheduled crawling of permitted sources
- URL frontier management
- Domain specific rate limiting
- Content extraction
- Structured data extraction
- Schema.org and JSON-LD parsing
- Professional entity extraction
- Company extraction
- Field normalization
- Duplicate detection
- Entity resolution
- Incremental indexing
- Data freshness management
- Retry queues
- Failure recovery
- Source provenance
- Deletion and opt-out handling

Prefer deterministic extraction techniques before using AI models.

Use AI extraction only when conventional parsers cannot reliably identify structured information.

Never fabricate missing fields.

## 5. Unified data model

Design canonical schemas for:

- People
- Companies
- Employment history
- Professional skills
- Professional locations
- Public profile references
- Data sources
- Field provenance
- Search documents
- Indexing jobs
- Crawl jobs

Each entity should have a stable internal identifier.

Track source URLs, collection timestamps, last verification timestamps, extraction methods and field level confidence where meaningful.

Keep personal contact details and sensitive personal attributes outside the initial search scope.

## 6. Search infrastructure

Evaluate the following technologies before choosing the most suitable implementation:

- PostgreSQL full text search
- PostgreSQL pg_trgm
- pgvector
- Typesense
- Meilisearch
- OpenSearch
- Apache Lucene
- Tantivy
- Quickwit

Compare them based on:

- Query latency
- Indexing throughput
- Memory consumption
- Disk usage
- Horizontal scalability
- Filtering performance
- Faceted search
- Typo tolerance
- Hybrid search support
- Deployment complexity
- Infrastructure cost

Start with infrastructure appropriate for the current project and expected dataset size.

Do not deploy an unnecessarily complex distributed cluster for a small initial dataset.

Introduce a search engine abstraction so the underlying implementation can evolve without rewriting the application.

## 7. Intelligent query engine

Implement a hybrid query understanding system.

For simple searches:

- Use deterministic parsing.
- Detect keywords and structured filters.
- Avoid unnecessary LLM calls.

For complex natural language searches:

- Use a lightweight configurable LLM.
- Generate validated structured search queries.
- Extract job titles, skills, industries, companies, locations and employment criteria.
- Expand relevant synonyms.
- Normalize equivalent job titles.
- Validate all generated filters.
- Reject unsupported or unsafe query operators.

Never execute arbitrary SQL or search engine instructions generated directly by an LLM.

The search engine must continue functioning when AI providers are unavailable.

## 8. Hybrid search and ranking

Support:

- Inverted index search
- Full text search
- Structured metadata filtering
- Semantic vector search where useful
- Hybrid ranking
- Prefix matching
- Typo tolerance
- Faceted filtering
- Query expansion
- Cursor based pagination

Rank results according to:

- Query relevance
- Exact keyword matches
- Professional title matches
- Skill matches
- Entity confidence
- Source reliability
- Data freshness
- Profile completeness

Use efficient candidate retrieval and reranking.

Do not perform vector similarity search against every record for every query.

Do not require an LLM to rank every search result.

## 9. Federated and live discovery

Implement two complementary search execution paths.

**Indexed Search**

Search Knockmail's existing index immediately and return relevant results.

**Live Discovery**

Search permitted external sources in parallel when existing coverage is insufficient.

Live discovery must:

- Execute source adapters concurrently.
- Use strict request timeouts.
- Stream results progressively.
- Normalize results into the canonical schema.
- Remove duplicates across providers.
- Cache permitted results.
- Schedule eligible records for indexing.
- Handle unavailable providers gracefully.

Never block the initial indexed search while waiting for external providers.

Respect source licensing before storing or redistributing discovered records.

## 10. Performance requirements

Treat these as engineering targets to benchmark, not guaranteed marketing claims:

- Cached search: under 50 ms server processing.
- Indexed keyword search: p95 under 100 ms.
- Structured filtering: p95 under 200 ms.
- Hybrid search: p95 under 500 ms.
- Natural language search: first useful results within 1 second where practical.

Measure network time, AI processing time, database time and search execution separately.

Implement:

- Connection pooling
- Request deduplication
- Query caching
- Parallel execution
- Request cancellation
- Efficient indexes
- Batch ingestion
- Backpressure
- Resource limits
- Load testing
- Performance regression tests

Report measured p50, p95 and p99 latency.

## 11. Long term scalability

Design the architecture to evolve through:

- 10,000 profiles
- 100,000 profiles
- 1 million profiles
- 10 million profiles
- 100 million profiles
- 1 billion profiles

At each stage, evaluate storage requirements, index size, memory requirements, ingestion throughput, refresh costs and search latency.

Do not claim billion scale capacity until it has been demonstrated.

Never generate fake records to inflate the public profile count.

Synthetic datasets are permitted only for explicitly labeled development and load testing.

## 12. Search interface

Design a premium, minimal search interface.

Include:

- Prominent natural language search bar
- People and Companies tabs
- Search suggestions
- Recent searches
- Advanced filters
- Search result counts
- Search execution time
- Progressive results
- Result sorting
- Public source links
- Data freshness indicators
- Loading, empty and error states
- Keyboard navigation
- Responsive layouts

Reuse Knockmail's existing design system and components.

Avoid excessive cards, gradients, decorative AI elements and chatbot style interfaces.

Prioritize information density, typography, accessibility and interaction quality.

## 13. Developer API

Expose documented endpoints for:

- People search
- Company search
- Search suggestions
- Faceted search
- Natural language query interpretation
- Streaming live discovery
- Profile retrieval
- Source health
- Index statistics

Use validated request and response contracts, pagination, rate limiting and appropriate authentication.

Keep the search engine usable by both Knockmail and future external applications.

## 14. Open source and cost principles

The core search engine must remain open source and self hostable.

Prioritize:

- Free and openly licensed data sources
- Low cost infrastructure
- Local development
- Provider independence
- Optional bring your own API keys
- Incremental scaling
- Efficient resource consumption

Commercial providers should be optional coverage accelerators, not mandatory dependencies.

Calculate the estimated cost of discovering, storing, indexing and refreshing each million usable profiles.

## 15. Security and privacy

Implement:

- SSRF protection for crawlers
- Safe URL validation
- Query injection prevention
- Protection against malicious webpage content and prompt injection
- Abuse prevention
- Rate limiting
- Source specific access policies
- Data provenance
- Data minimization
- Profile correction and removal workflows
- Suppression lists that prevent removed profiles from being reindexed

Treat collected web content as untrusted data.

## 16. Execution and deliverables

Do not stop at a theoretical architecture.

First audit the existing codebase and produce an implementation plan. Then implement the smallest production quality end to end search pipeline using real, permitted data.

Deliver:

- Working people and company search
- Modular data source adapters
- Data ingestion workers
- Canonical database schemas
- Search indexing infrastructure
- Intelligent query parser
- Ranking and deduplication engine
- Search interface
- Documented API
- Automated tests
- Performance benchmarks
- Local development instructions
- Deployment documentation
- Data source inventory
- Scalability and cost analysis

Use actual test results to verify functionality.

Maintain a living implementation document in the repository.

Make practical engineering decisions based on the current codebase. Build incrementally, avoid premature complexity, and never sacrifice search quality, data integrity or performance for marketing claims.

The final objective is to establish Knockmail as an independent, fast, developer friendly professional search engine with continuously expanding real data coverage.

## **The most important performance decision**

Use AI only when it adds value.

Illustrative target latency, not measured benchmarks

Cached search

50 ms

Keyword search

100 ms

Filtered search

200 ms

Hybrid search

500 ms

AI interpreted search

1000 ms

Google does not crawl the entire internet every time someone searches. It searches an existing index. Knockmail should operate on the same fundamental principle, with live discovery supplementing its index.

## **Suggested initial technology stack**

| Layer                  | Technology                            |
| ---------------------- | ------------------------------------- |
| Frontend               | Existing Next.js                      |
| Core search service    | TypeScript initially                  |
| Search engine          | Typesense, subject to benchmarks      |
| Canonical database     | PostgreSQL                            |
| Semantic search        | pgvector                              |
| Job processing         | BullMQ                                |
| Cache                  | Redis                                 |
| Web extraction         | Crawlee                               |
| Large scale extraction | Python or Rust workers when justified |
| AI query understanding | Configurable LLM                      |
| Raw permitted datasets | S3 compatible object storage          |
| Monitoring             | OpenTelemetry                         |

This is a proposed starting stack, not a verified assessment of your current repository.

## **Positioning Knockmail**

Instead of copying the 1B+ marketing number, establish an identity that works regardless of your dataset size.

**Knockmail**

# **Find anyone in business. Just ask.**

Search professional profiles and companies with a single sentence.

*Open source. Fast. Developer friendly.*

Your long term competitive advantage should be the independent data collection, indexing and ranking infrastructure behind Knockmail. The email finder can subsequently operate as an enrichment layer on top of that search engine.
