# Architecture

Phase 00 is implemented as a TypeScript modular monolith in the existing Next.js app. src/server/config-schema.ts and config.ts own validated policy; waitlist/schema.ts and store.ts own signup/storage; http.ts bounds requests. Route handlers adapt those services. Discovery/REST/MCP modules below remain proposed.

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

Proposed result: email, domain, discoveryMethod, evidence[{url, observedAt}], checks{syntax,mx,mailbox}, verificationStatus, checkedAt and limitations. Avoid numerical confidence without calibration. REST and MCP must preserve the same evidence. See [security](SECURITY.md) and [AI/MCP](AI_MCP.md).
