# Architecture

Operator-only TrueMemory free search and resumable Wikidata JSONL ingestion added. Native API stays local. Live DuckDuckGo returned 202. SearXNG passed with a fixture only. Synthetic 10k import took 598 ms. Next validate a reviewed real snapshot and live self-hosted search. See [operator instructions](SEARCH_BACKEND.md).

Changed search CLI, store, Wikidata projection, dump and TrueMemory modules, Python bridge, benchmark, package scripts, environment example and search source tests. Typecheck and lint passed. Full suite 209 passed, two skipped.

Phase 00 and the first bounded discovery increment are implemented as a TypeScript modular monolith in the existing Next.js app. src/server/config-schema.ts and config.ts own validated policy. waitlist/schema.ts and store.ts own signup, settings and persistent quotas. http.ts bounds input. Discovery uses discovery/service.ts for release, identity and quota policy, discovery/engine.ts for orchestration, discovery/extract.ts for public evidence and network/public-web.ts for bounded HTTPS. The finder UI and its internal route use these services. REST/MCP adapters remain proposed. See [discovery](DISCOVERY.md).

```mermaid
flowchart TD
  UI[Web UI] --> Policy[Release / identity / scopes / quotas]
  API[Future REST adapter] --> Policy
  MCP[Future MCP adapter] --> Policy
  Policy --> Services[Waitlist / discovery / verification]
  Services --> Storage[Storage repositories]
  Services --> Network[Bounded public-source network adapter]
  Docs[Reviewed project files] --> Context[Optional read-only context MCP]
```

Proposed `src/server/` modules: config, policy, waitlist, discovery, verification, network, storage and audit. Services must not depend on React or MCP. Adapters must validate inputs and use shared policy; services must enforce operational bounds so alternative callers cannot bypass limits.

Recommend SQLite on a persistent mounted volume for a single Docker instance, or PostgreSQL plus shared abuse counters for multiple hosted instances. Final choice and access packages remain pending. Ephemeral serverless disks must not store production records.

DNS and network work should use the Node runtime. Long crawling/SMTP jobs may later need a bounded worker; introduce queues only when measured budgets justify them. Optional SMTP must be isolated and off by default.

Email verification is implemented in src/server/verification. Its shared service enforces release, authenticated identity, suppression, SQLite quotas and concurrency before the engine runs syntax, mail routing and offline signals. network/smtp.ts owns the optional bounded SMTP state machine. It pins public IPs and retains hostname certificate verification for STARTTLS. The verifier page, internal web adapter and inline discovery UI use the same service. No message is sent. See [verification](VERIFICATION.md).

Domain search is implemented in src/server/domain-search and shares network/public-site.ts and the HTML parser with discovery. It uses a distinct gate, quotas and result contract. Role labels are shared with verification through a small address-kind helper. It returns at most 25 published addresses with source evidence and never performs automatic mailbox checks. See [domain search](DOMAIN_SEARCH.md).

Proposed result: email, domain, discoveryMethod, evidence[{url, observedAt}], checks{syntax,mx,mailbox}, verificationStatus, checkedAt and limitations. Avoid numerical confidence without calibration. REST and MCP must preserve the same evidence. See [security](SECURITY.md) and [AI/MCP](AI_MCP.md).

## Initial independent professional-search backend

The bounded [indexed backend](SEARCH_BACKEND.md) is implemented in `src/server/search`: canonical professional records, an allowlisted Wikidata adapter, SQLite FTS5 storage, a durable leased worker and persistent suppression. It uses a separate database by default and explicit `FEATURE_PEOPLE_SEARCH` release gating. `/api/search/people` and `/api/search/companies` require existing sessions and same-origin requests; operator ingestion/stats/removal use the existing admin bearer policy. Keyword retrieval is local; searches do not call providers or LLMs. No contact details are projected into this index. This is a small real-data slice of [the living search plan](../document.md), not a completed semantic/natural-language or large-scale engine.
