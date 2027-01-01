# Indexed professional search backend — first working slice

Status: implemented and tested locally, backend only. This is a small real-data vertical slice of [the independent-search plan](../document.md), not the complete proposed platform.

## What runs today

- Persistent SQLite FTS5 index for people and company/organization records, separate from auth/contact data.
- English Wikidata names, explicit occupations, reported employer statements and company website domains. Personal contact details, birth dates, gender, nationality, residence and images are excluded.
- Source item URLs, property provenance, CC0 licence, collection time, available source modification time and explicit uncertainty.
- Plain keyword AND search with BM25 relevance, deterministic tie-breaking, exact role/company/domain filters and keyset cursors. Cursor use is rejected after an index-generation change or for a different query/filter set.
- Operator ingestion queue with active-job deduplication, atomic batch commits, cross-process leases, bounded retry, source pacing, cancellation and suppression.
- Session-authenticated HTTP search endpoints and token-protected administrative controls. The public API/MCP flag remains unimplemented; these are internal application endpoints.

There is no natural-language interpretation, Boolean language, typo tolerance, semantic retrieval, broad web crawling, similar-profile search, facets or automatic people discovery yet. Existing email-finder providers are unchanged. Queries search only the explicitly ingested corpus.

## Why SQLite first

The repository already uses Node SQLite, and the installed build exposes FTS5. It provides a real inverted index without a new service or dependency installation. The store is isolated behind `SearchIndexStore`; the source contract is `SearchSourceAdapter`. The queue/worker and HTTP boundary are separate modules.

This selects a practical first local backend, not a large-scale engine winner. PostgreSQL/pg_trgm/pgvector, Typesense, Meilisearch, OpenSearch/Lucene, Tantivy and Quickwit remain future comparative evaluation candidates in `document.md`. No distributed-scale claim is made. The existing TypeScript compiler runs standalone worker source through a repository-scoped loader; it is a development dependency that must be present in the full worker checkout. The Next server uses its compiled application code.

## Source policy

The first enabled adapter is Wikidata structured item data, whose structured-data licence is [CC0](https://www.wikidata.org/wiki/Wikidata:Licensing). The adapter uses the [Wikibase Action API](https://www.mediawiki.org/wiki/Wikibase/API), with a descriptive project User-Agent, `maxlag=5`, serial bounded batches and shared pacing. See [MediaWiki API etiquette](https://www.mediawiki.org/wiki/API:Etiquette).

| Property | Initial adapter behavior |
| --- | --- |
| Input | One to twenty explicit Q IDs, supplied by the operator |
| Selection | Direct human type plus occupation/employer, or supported organization/company types |
| Requests | Initial entities plus at most one referenced-label batch, up to fifty labels |
| Bounds | Twelve seconds per request; thirty seconds per job; four MB per response; redirects disabled |
| Pacing | Database-coordinated minimum 1.1 seconds between reserved source request slots; shared source cooldown blocks other jobs without consuming attempts |
| Errors | No partial batch commit; at most two attempts, delayed at least sixty seconds; source Retry-After honored; excessive delay ends automatic retry |
| Use | Public professional-data projection only; no contact enrichment or mailbox check |
| Freshness | Thirty days since collection; expired records excluded and purged on next store access |
| Removal | Persistent entity-ID suppression, immediate record/full-text deletion, reindex prevention |
| Jobs | Terminal metadata expires after seven days on access; active queue capped at fifty |

A reported employer without an end date is not proof of current employment. Fields can be missing, inaccurate or outdated. Collection time is not verification time. Direct type checks intentionally miss unsupported subclasses rather than infer entities. Referenced-label resolution is bounded; unresolved fields are omitted. No free-text biography is indexed for people.

The public-source policy and privacy statement are separate from optional saved email-finder results. Global index records persist by design; search queries are not retained. The [privacy notice](../src/app/privacy/page.tsx) describes retention and correction/removal via the operator. An operator must review expansion to other sources before enabling new collection.

## Local operation

Use the existing full checkout and installed dependencies, Node matching the project's engine, and an eligible public/public_beta release. Production retains the existing HTTPS/privacy-contact requirements. Set these server-side values:

```dotenv
FEATURE_PEOPLE_SEARCH=true
# Optional. Default is WAITLIST_DB_PATH followed by .search.sqlite
SEARCH_INDEX_DB_PATH=./data/people-search.sqlite
```

The local `.env` flag was enabled during implementation; it is ignored by Git. `.env.example` leaves the new feature off until an operator opts in. Auth, contact records and secrets are not copied into the index.

```powershell
npm run search:enqueue -- Q80 Q34253 Q2283 Q312
npm run search:worker -- --once
npm run search:status
npm run search:query -- person "Tim Berners-Lee"
npm run search:query -- company Microsoft
# Continuous worker: run as a separate supervised process
npm run search:worker
# Operator removal, persistent across refresh
npm run search:suppress -- wikidata:Q312
```

`--once` reports whether a ready job was attempted. Inspect job status for completion/retry. Long-running workers must restart after environment changes; persisted maintenance controls are checked during jobs. Keep a persistent writable volume for the SQLite database and its WAL files. Multiple local processes coordinate through that database; this is not a multi-host distributed storage design. Do not commit the database.

## HTTP contracts

| Endpoint | Contract |
| --- | --- |
| `POST /api/search/people` | Existing signed-in session plus matching Origin; keyword person search |
| `POST /api/search/companies` | Same policy; company/organization search |
| `GET /api/admin/search-index` | Existing `ADMIN_EXPORT_TOKEN` bearer; counts/job state/source metadata |
| `GET /api/admin/search-index?job=<uuid>` | Operator-only ingestion status |
| `POST /api/admin/search-index` | Operator bearer; body `{ "ids": ["Q80"] }`; queues work, returns 202 |
| `DELETE /api/admin/search-index` | Operator bearer; `{ "action": "suppress", "id": "wikidata:Q80" }` or cancel a job UUID |

Search input:

```json
{ "q": "computer scientist", "role": "computer scientist", "limit": 10 }
```

Optional filters are `role`, `company`, `domain`; optional `cursor` must be returned from the same query/filter/limit combination. Filters are exact, normalized matches, not semantic or fuzzy interpretation. Company-employment filtering excludes statements with an end date, while still labelling remaining statements unverified. No SQL or raw FTS operator input is accepted. Limits are one to twenty-five results, two hundred query characters and twelve tokens. Unknown fields are rejected. Responses contain real `total`, `nextCursor`, `generation`, source-bearing records, coverage limits and timing.

Search requires the new flag, eligible release mode, a valid existing session and same-origin request. Limits are sixty requests per user per minute and six hundred per index per minute. Rate keys are HMAC identifiers; raw query terms are not stored in quota rows. Administrative writes additionally reject a conflicting Origin. Maintenance disables searches and ingestion; authorized removal remains possible. All API responses use no-store semantics.

`timing.indexServiceMs` covers index-store initialization, quota and search; `timing.serverMs` additionally covers handler configuration, authentication and body parsing. Neither is a browser rendering metric. The live check separately measures HTTP wall time. HTTP transport/serialization overhead is not attributed to individual network components.

## Verification and measured limits

A real fresh-database run ingested and returned:

| Record | Kind | Source |
| --- | --- | --- |
| Tim Berners-Lee | person | [Q80](https://www.wikidata.org/wiki/Q80) |
| Linus Torvalds | person | [Q34253](https://www.wikidata.org/wiki/Q34253) |
| Microsoft | company | [Q2283](https://www.wikidata.org/wiki/Q2283) |
| Apple Inc. | company | [Q312](https://www.wikidata.org/wiki/Q312) |

The first compiled local check ingested four records in 2937ms. Twenty sequential warm person queries measured HTTP p50/p95/p99 9.05/10.72/11.31ms; handler 5.95/7.00/7.07ms; index service 2.84/3.64/3.71ms. Windows, Node26.15.1, Next16.5.3, local HTTP development policy; hardware unspecified. This four-record test is not evidence of performance at ten thousand or a billion records, concurrency, cold startup or production TLS.

That first live check also passed missing-session/admin-token rejection, origin rejection, input/operator validation, maintenance denial, suppression and quota enforcement. It removed the test account and stopped the test server. Its database/report remain ignored under `data/`. Two people and two companies were separately ingested into the local working index after the isolated check; no paid source or LLM was used.

Reproduce after building the isolated compiled target:

```powershell
$env:KNOCKMAIL_AUTH_E2E='true'
npm run build
npm run test:search:live
```

The check chooses a free local port, creates fresh databases and uses the real free Wikidata API. It never opens the UI, submits email-finder queries, logs in to third-party sites or calls HasData/TinyFish. It intentionally suppresses one entity in its isolated index to verify removal. Do not use this small corpus to advertise broad search coverage.

A later fresh live-check ingestion encountered Wikidata `maxlag`. Its normal delayed retry also received `source_maxlag`, so the job ended after two attempts with no records committed. No limit was bypassed and no paid fallback was called. This later run did not reach its HTTP benchmark stage. The local working four-record index remained available; the running local endpoint returned401 to an anonymous request, as intended. Source failures now carry safe diagnostic codes and a shared cooldown prevents other queued jobs from immediately retrying an overloaded source. Live checks can fail when the upstream source is unavailable; inspect operator job status/failure.json and respect the source delay.

Unit tests cover persistence, filters, source identity, strict schemas, cursor behavior, atomic rollback, expired records, suppression/reindex prevention, quotas, queue deduplication, leases, cancellation, paused jobs, retry bounds and source-field minimization.

## Next backend increments

1. Expand a reviewed real corpus and measure retrieval quality, cold/warm and concurrent latency at declared sizes.
2. Strengthen multilingual normalization and entity resolution across independently licensed sources; retain ambiguous identities separately.
3. Add approved deterministic adapters with field-level storage/retention policies, refresh scheduling and source health.
4. Benchmark alternative engines before selecting a separate service or adding semantic retrieval.
5. Add suggestions/facets, a documented filter grammar and optional model interpretation only after baseline quality is measured.

The search UI remains future integration. The user's latest instruction prioritizes backend work; no new people-search UI was added.
## TrueMemory research and offline Wikidata import

The operator CLI requires the same eligible release and enabled search feature as ingestion. Native API search remains local. These commands do not enable a public API or background web queries.

### Optional web research

Set TRUEMEMORY_ROOT in the ignored environment to a trusted [TrueMemory checkout](https://github.com/amansagarlabs/TrueMemory/tree/9283f32639e9b7481c57fb89d69f13c5ac265dd1). The bridge checks the normalized SHA-256 of backend/services/search_router.py before execution. Use Python 3.11+ with httpx and beautifulsoup4 available under isolated mode.

    npm run search:research -- company Microsoft

This prints local matches first, then sends only the query text via the pinned router to DuckDuckGo HTML. Set TRUEMEMORY_SEARXNG_URL to a trusted local instance such as http://127.0.0.1:8080 to select SearXNG instead. Configure that instance for free providers only. External engines may retain queries. Use only approved public terms. There is one provider call, five hits maximum, a nine-second process deadline and a 128 KiB stdout cap. The upstream Python client buffers responses. Do not expose this operator tool as a public endpoint.

Results are untrusted links and snippets. KnockMail does not follow them, infer employment, save them to the corpus or treat them as email evidence. Indexed suppressions do not filter external links. No Tavily, Brave, model or paid fallback runs. A live Microsoft query found one local record but DuckDuckGo returned HTTP 202. The actual Python router passed a loopback SearXNG fixture check. Live SearXNG remains untested.

### Reviewed local snapshots

    npm run search:import -- ./data/reviewed.jsonl 1000 8388608
    node scripts/benchmark-search-import.mjs

Supply an immutable, uncompressed, operator-reviewed Wikidata CC0 slice with one complete raw entity per UTF-8 line. Standalone array brackets and trailing commas are accepted. Preserve the real snapshot timestamp as file mtime. The operator must verify provenance and freshness before import. Never pass arbitrary web results or personal CSV files. No download occurs.

Arguments bound rows and input bytes per invocation. Each line must fit 4 MiB. Repeat the command to resume at the last committed byte for that path, size, inode and modification time. Ctrl+C stops the stream. Batches of 50 commit records and offsets together. Counters are per run. An existing ID is updated only when the snapshot observation timestamp is newer. This compares collection timestamps, not Wikidata revision timestamps, and a newer snapshot may omit labels available from the online adapter. Suppressed IDs remain excluded. Input limits do not cap SQLite disk use. The label pass resolves references present in the supplied snapshot. The online queue can supply labels absent from a slice. Compressed imports, refresh scheduling, storage quotas and broader provider management remain open.

A streaming first pass stores English labels in the search SQLite database, resolving references even when their rows occur later. Label batches and byte offsets commit atomically, allowing interrupted scans to resume. A completed label index is reused for the same path, size, modification time and file identity. The operator must keep snapshots immutable. The row and byte limits apply to the import pass, not the initial label pass. Allow disk space for the persistent cache. Labels expire with the snapshot after 30 days and are purged on the next store access. Suppression removes cached labels and blocks their reinsertion. Rows over 4 MiB are rejected. An existing person with unresolved references is skipped with its original evidence and observation time preserved.

An earlier real-data check used the first 2 MiB of the official compressed Wikidata dump, expanded to 12 MB with complete lines retained. Of 49 complete entity rows, six met current index rules and were imported into an isolated SQLite database. A search for George Washington returned one record in 1.74 ms of index time. This small prefix is not representative of the whole corpus, and no thousand-record target was reached.

Live SearXNG was tested in a temporary local Docker container with JSON output enabled. The TrueMemory CLI query for Microsoft returned the existing indexed company and external links including Microsoft and LinkedIn. The test container was removed afterward. Provider results are unverified web references.

On local Windows Node 26.15.1, isolated fresh SQLite files, single process, synthetic minimal company rows, import only excluding fixture generation and count checks, 1,000 took 88 ms and 10,000 took 598 ms in one run. Both counts matched. Skipping FTS deletion for confirmed inserts reduced the 10,000 run from 10.28 s. That synthetic test did not measure real dump throughput or larger scales.

The larger isolated test downloaded the first 64 MiB of the official compressed Wikidata dump, retained complete English-labelled entities and reduced each row to the fields used by the importer. The resulting 18,285,146-byte slice contained 9,128 real rows. On local Windows with Node 26, 2,603 records were indexed in 5.21 seconds including process startup and both passes: 2,522 people and 81 companies. A repeat resumed at the completed checkpoint without indexing more records. George Washington returned one result with 1.58 ms index service time. The prefix is not representative, and the test did not measure full-dump scalability or concurrency.

A subsequent isolated benchmark used the first 256 MiB of the official compressed Wikidata dump. Complete English-labelled entities were reduced to the fields used by the importer, producing 50,718 rows in an 88,810,699-byte file. On Windows with Node 26, the first 15,000 rows indexed 6,652 entities in 8.06 seconds, including the initial full label pass and process startup. A resumed run processed 35,718 rows and indexed 10,407 more in 5.93 seconds, reusing labels and scanning zero label bytes. Total indexed entities were 17,059, comprising 16,553 people and 506 organizations. The SQLite file was 30,031,872 bytes after close. A George Washington query returned two results in 2.93 ms index time. Timings are single local runs on a prefix, not full-dump or concurrent performance claims. The label cache contained 50,718 labels.

## 100,000-entity benchmark

A fresh isolated benchmark on Windows, Node 26.15.1, used the first 1.5 GiB of the official 2026-12-29 Wikidata compressed dump. Its first 256 MiB were already downloaded. The five further byte ranges used the dump ETag and matching Content-Range. Complete English-labelled entities were reduced to English labels and P31, P106, P108 and P856 statements, retaining original IDs and available modification timestamps. The 695,893,526-byte slice held 633,307 real rows and used the official dump modification time for freshness. This is a partial, field-reduced snapshot, not the full Wikidata corpus.

The first import processed 200,000 rows and indexed 62,474 records in 56.51 seconds, including the initial 695,893,526-byte label scan, SQLite writes and npm/Node startup. A second invocation processed 200,000 more rows and indexed 49,147 in 19.31 seconds. It reused the completed cache and scanned zero label bytes. The index then held 111,621 records: 106,487 people and 5,134 organizations. The label cache held 633,286 labels. On close, the SQLite file was 258,494,464 bytes. This is one local run, not a controlled before/after comparison. Repeated SQL statements are now prepared once per store or batch.

Only 11,713 indexed people had a resolved occupation label and 2,161 had a resolved employer. Of organizations, 3,862 had a website domain. Referenced items absent from the downloaded prefix cannot be resolved, so this corpus is not a complete professional directory.

Warm single-process searches used five warmups and 30 timed direct index calls per query, with limit 10. They exclude HTTP, authentication, cold starts and concurrent load. Person George Washington matched 2 records with p50 0.26 ms, p95 0.32 ms and p99 0.35 ms. Person engineer matched 25 with p50 0.33 ms, p95 0.41 ms and p99 0.47 ms. Person president matched 4 with p50 0.18 ms, p95 0.29 ms and p99 0.40 ms. Organization university matched 31 with p50 18.39 ms, p95 26.45 ms and p99 31.60 ms. Organization company matched 78 with p50 1.07 ms, p95 1.26 ms and p99 1.74 ms. With 30 observations p99 is the slowest measurement. Reproduce with `node scripts/benchmark-index-search.mjs <isolated-db-path>`.

## 1,000-entity importer check

A fresh isolated test on 2027-01-01 used the first 7,000 English-labelled rows from the existing field-reduced 2026-12-29 official Wikidata dump slice, preserving the dump timestamp. It contained 11,268,786 bytes. The baseline importer indexed 1,309 entities in 3.04 seconds including npm/Node startup. Following the optimization, one whole-file run in a different fresh database indexed the same 1,309 in 1.61 seconds. These are single sequential runs; filesystem cache and normal machine variation make the difference insufficient to establish a causal speedup. Full stored entity IDs and documents matched between the baseline and optimized split-run databases.

The optimized importer resolves occupation and employer references only for directly classified humans, and commits label batches of 2,000 rows rather than 500. A separate fresh split run indexed 545 of the first 3,500 rows in 1.44 seconds, then 764 of the next 3,500 in 1.12 seconds. The second run reused the completed label cache and scanned zero label bytes. The index contained 1,240 people and 69 organizations. Of those, 64 people had a resolved occupation, nine had a resolved employer, and 62 organizations had a website domain. The prefix excludes many referenced labels and does not represent the whole corpus. The SQLite database occupied 2,985,984 bytes after close.

Warm direct index searches used five warmups and 30 timed calls per query, limit 10, without HTTP, authentication or concurrency. George Washington returned one match, p50 0.18 ms and p95 0.23 ms. Engineer, president and university returned zero, with p95 0.12, 0.11 and 0.16 ms respectively. Company returned two matches, p50 0.12 ms and p95 0.14 ms. Empty-result times do not establish performance for populated queries.
