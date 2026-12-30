# Discovery engine research and approved expansion

Reviewed 2026-12-30 against the current repository and primary upstream sources. The user separately authorized targeted TinyFish query/extraction improvements and the same-ten isolated benchmark. The user subsequently approved the architecture plan. The phases below are now implemented locally as described in [Discovery architecture](../DISCOVERY_ARCHITECTURE.md); no production deployment is claimed.

## Existing components to reuse

KnockMail already has authenticated finder, domain-search and verifier services, release controls, SQLite through `node:sqlite`, persistent quotas/domain suppression, guarded DNS-pinned HTTPS, robots-aware bounded crawling, Crawlee core scheduling, local Crawl4AI conversion, JSON-LD extraction and optional search/profile adapters. Verification separates syntax, DNS/MX, disposable/role signals and optional SMTP/accept-all outcomes. Better Auth shares the existing SQLite infrastructure. There is no ORM to preserve or replace. Contact bodies, person queries and results remain unsaved by default. The approved implementation adds operator-enabled, explicitly consented retention with expiry, ownership checks and erasure controls.

## Requested upstream review

Repository metadata was fetched from GitHub's API; runtime/dependency manifests and project documentation were read. Push dates indicate activity, not production assurance. No package or upstream script was installed or executed.

| Project | Availability/activity observed | License/runtime/dependencies | Useful capability and decision |
| --- | --- | --- | --- |
| [open-hunter](https://github.com/Sebastianrodaaa/open-hunter) | Public, not archived; pushed 2026-11-17 | MIT; Python >=3.10; dnspython; alpha0.1.0 in [manifest](https://github.com/Sebastianrodaaa/open-hunter/blob/main/pyproject.toml) | CLI domain/finder/verifier, provenance, suppression, Common Crawl and pattern inference. Its published accuracy experiment is synthetic. Reuse architectural ideas, not inferred addresses as published contacts; replacing our transport/verification is unnecessary. |
| [Crawlee](https://github.com/apify/crawlee) | Public, not archived; pushed 2026-12-30 | Apache-2.0; core4.0.2 requires Node >=22.15; broader browser packages add their own runtime needs | Already integrated for memory queue scheduling. Keep the existing public-network policy rather than enabling its default networking or persistent contact storage. |
| [Reacher](https://github.com/reacherhq/check-if-email-exists) | Public, not archived; pushed 2026-12-16 | [MIT](https://github.com/reacherhq/check-if-email-exists/blob/master/LICENSE.md), confirmed with core manifest; Rust workspace with Tokio, async-smtp, Hickory DNS and supporting libraries | HTTP/CLI syntax, DNS, SMTP and catch-all signals. Outbound port25 is required for SMTP; policy refusals and catch-all remain inconclusive. Optional HTTP adapter implemented and fixture-tested; no live Reacher service, probes or proxy setup provisioned. |
| [Firecrawl](https://github.com/firecrawl/firecrawl) | Public, not archived; pushed 2026-12-30 | Root [AGPL-3.0](https://github.com/firecrawl/firecrawl/blob/main/LICENSE); TypeScript service; full compose uses Redis, Postgres and Playwright services | Scraping, crawling, Markdown/structured output; local/self-hosted/cloud capabilities differ. Existing transport/Crawl4AI covers the immediate need with fewer services. No adoption or provider substitution. |
| [Scrapy](https://github.com/scrapy/scrapy) | Public, not archived; pushed 2026-12-28 | BSD-3-Clause; Python >=3.11; Twisted, selectors/lxml and supporting network libraries | Mature crawling, middleware and throttling. A separate Python crawler would duplicate our current scheduler. Reserve for a separately approved indexing service if measurements justify it. |
| [Common Crawl](https://commoncrawl.org/) | Site and latest-crawl/index resources available; active2026 corpus releases | Hosted historical crawl data/index APIs, not a drop-in application package or universal permission to reuse underlying content | Historical URL discovery can be useful. [Terms](https://commoncrawl.org/terms-of-use) restrict personal-information harvesting separately from crawled content; do not treat this as permission for a contact database. No integration proposed for email extraction without a permitted-use review. |

## Immediate authorized increment

1. Inspect a bounded alternative query for the eight misses, avoiding a mandatory literal `@domain` term. Keep the same ten names/domains for evaluation.
2. Run at most two complementary TinyFish queries, stopping on a qualifying result. Reserve the existing shared provider budget before every outgoing request; preserve the20/hour and50/day limits. Never retry HTTP authentication/allowance failures automatically.
3. Improve deterministic extraction only where evidence supports it: identical Markdown/mailto occurrences should not count as different people; explicit textual `(at)`/`[at]` and `(dot)`/`[dot]` forms may be normalized without inventing characters. Preserve original snippets and the published/inferred/verified distinction. Masked or protected missing addresses remain missing.
4. Test wrong-person, previous-employer, role, personal-address, source-URL, budget and provider-failure cases. Rebuild and benchmark the same ten via a fresh isolated database, HasData off. Report unrecovered misses honestly; changing candidates or inventing addresses would not fix coverage.

No new crawler, mandatory paid API, LLM or contact-storage migration is needed for this increment.

## Larger engine plan: awaiting approval

1. Define a small shared provider contract around existing server services: configuration, cancellation, per-request budget, source policy, evidence timestamps, error/coverage reporting and deterministic deduplication. Retain current UI adapters and the Base UI/Nova design.
2. Add only permitted source adapters with explicit provenance. LinkedIn/X private/account access stays excluded; additional APIs require authorized credentials and approved scope. Add per-domain and per-contact suppression before any contact storage or new external source execution.
3. Propose a separate opt-in schema for companies/domains, contacts, source observations, verification runs, jobs and suppression records. Define deletion, expiry, access controls and backup handling first. Search history should default off; changing the current no-history promise needs explicit approval and corresponding product/privacy changes.
4. Introduce bounded durable jobs and incremental progress only after defining crash recovery, cancellation, domain pacing, per-user quotas and retention. Existing metadata-only caches and ephemeral Crawlee scheduling remain until then.
5. Evaluate an optional Reacher HTTP adapter against the existing verifier using controlled fixtures. Preserve `unknown`, `accept_all`, domain routing and mailbox acceptance as distinct outcomes. Do not label contact identity or inbox delivery as verified.
6. Calibrate any proposed confidence display against reviewed evidence/identity fixtures and representative live samples; avoid arbitrary accuracy percentages. Validate provenance, opt-outs, SSRF, retention and partial-failure UI before a production readiness claim.

The user approved and authorized these phases. Local implementation now includes shared provider policies/concurrency, suppression, opt-in SQLite retention and deletion, leased background jobs with progress and cancellation, database-backed host pacing, optional Reacher and evidence-basis reporting without invented accuracy percentages. Defaults keep persistence, jobs and Reacher disabled. See the architecture document for precise configuration and limitations. Same-ten testing remains 2/10, both TinyFish snippets; this is not a production-readiness or accuracy claim.
