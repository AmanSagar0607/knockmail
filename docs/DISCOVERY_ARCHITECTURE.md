# Discovery architecture and operations

The approved [research plan](research/DISCOVERY_ENGINE_PLAN.md) is implemented around the existing services. This is a tested local implementation, not a production deployment or a guarantee of coverage, deliverability or identity.

## Source execution and evidence

`src/server/discovery/providers.ts` supplies the common provider runner/policy registry. The finder schedules optional TinyFish, HasData and public-profile adapters (including separately selected no-key Bluesky biographies) with configurable concurrency1–3 (default2), alongside the bounded company-site path. Domain search uses the same website policy. Existing adapter credentials, per-request quotas, cancellation, timeouts, source scope and parsing remain authoritative. Provider failure does not discard successful independent sources. Automatic HTTP failure retries remain disabled. Active duplicate finder requests for the same owner/name/domain/provider choices are rejected with409; the process-local keyed fingerprint is removed on completion, not retained as search history.

Crawlee selects ephemeral URL queue candidates; the existing guarded transport owns DNS pinning, public-address enforcement, robots, request caps and redirects. SQLite host pacing now reserves time across concurrent searches/processes, including robots requests. Current minimum pacing is1s, or the permitted declared delay. Delays above the existing5s limit still deny access. Short-lived robots/navigation caches remain metadata-only; contacts and raw pages are not shared result caches.

Evidence retains source URLs, excerpts, observation times, source provider/engine and snippet/third-party flags. Its `assessment` describes the basis (`page_section`, `structured_record`, `public_profile`, `search_snippet`) and distinct source hosts. This is deliberately not a claim of independent corroboration or a probability. Identity remains `unconfirmed`; probability remains `not_calibrated`. Reviewed synthetic identity/URL/normalization fixtures and the live third-party sample do not supply enough independently verified identities to estimate accuracy. No numerical confidence percentage or automatic identity verification is displayed.

## Explicit retention and schema

Set `DISCOVERY_PERSISTENCE_ENABLED=true` to expose opt-in retention. It defaults false. Normal finder, domain-search and verification requests do not save queries or result bodies. The `remember` request flag must be explicitly true and storage enabled. The UI sends the retention duration shown at consent; the server uses the lesser of that duration and current operator policy. `DISCOVERY_RETENTION_HOURS` defaults24 and accepts1–168.

Tables are added idempotently to the existing SQLite database; Better Auth and waitlist records are preserved. There is no new ORM or external database dependency.

| Table family | Stored content and controls |
| --- | --- |
| `discovery_companies` / `discovery_contacts` | Owner-scoped domains, opted-in published addresses and queried name where available; deduplicated per owner/address; expiry indexed |
| `discovery_sources` | Source URL, original excerpt, provider/engine and observed time; cascades when its contact is deleted |
| `discovery_verifications` | Owner-scoped opted-in check results and expiry; separate from discovery/identity claims |
| `discovery_jobs` | Explicitly consented background input, bounded progress, preliminary evidence, final result and expiry; leased execution and active-query deduplication |
| `discovery_suppressions` | Keyed domain, person-at-domain or email exclusions; no raw targets retained in the suppression key table |
| `discovery_owner_epochs` | Keyed deletion generation; prevents an in-flight retained search from recreating erased records |
| `discovery_pacing` | Keyed host reservation and short expiry; no contact contents |

Expired content is unavailable on read. Request/worker housekeeping physically removes expired records; an inactive server cannot run timers. Source deletion cascades, `secure_delete` is enabled, and a deletion epoch fences in-flight retention. SQLite WAL files, filesystem snapshots and backups can retain previous bytes until their own lifecycle completes; the operator must protect access and expire backups consistently. Do not claim that application deletion erases every external or backup copy.

Authenticated users can review their own records at `/discovery-history`; `GET /api/discovery-data` and `DELETE /api/discovery-data` provide owner-scoped access and erasure. Access/deletion remains available when new discovery is paused. There is no cross-user result cache. Deleted/expired auth accounts cannot execute queued work; existing retained records remain subject to explicit deletion and the configured expiry.

## Background jobs and incremental progress

Set `DISCOVERY_JOBS_ENABLED=true` together with persistence. The UI offers an unchecked background/retention option. `POST /api/discovery-jobs` requires an authenticated same-origin request, `consent:true`, bounded `retentionHours` and a valid finder `input` with confirmed domain. The server never queues credentials supplied in request data; strict input schemas reject them. Active equivalent jobs reuse their owner-scoped ID.

The Node startup hook preserves configuration validation and starts a lightweight worker. Submission also ensures it is started. It requires an always-running Node server and durable SQLite storage; serverless suspension or ephemeral disks are not suitable. No Redis, browser service or new package is required. Jobs use FIFO claims, a90s renewable lease, unique attempt tokens, at most two crash-recovery attempts, and fenced updates. A lost lease may repeat a public read after a crash; each real attempt goes through the ordinary finder service and source quotas. Failed HTTP requests are not retried automatically.

There are at most20 active jobs globally and3 per owner. Submission quotas additionally allow20 per owner/hour,60 globally/minute and200 globally/day. Normal finder/domain/provider quotas still apply at execution; jobs never bypass policy or quota gates. Release/suppression/cancellation is rechecked while running. Progress contains bounded provider metadata; preliminary candidate snapshots are retained only within consented jobs. They are explicitly unchecked, not final verification results. Inputs are redacted after completion/failure; canceled jobs clear candidate/result snapshots. Deletion/cancellation fences stale workers and never creates a second independently retained contact copy for background results.

`GET /api/discovery-jobs?id=<uuid>` exposes only the session owner's state, bounded progress, preliminary candidates and completed result. `DELETE /api/discovery-jobs` with `{id}` cancels owned work. A browser can leave and later inspect saved jobs. Stopping browser polling alone does not cancel background work; use Cancel or delete saved data. Expired jobs cannot be reopened. Restart the server after worker-code or configuration changes.

## Suppression and removal

The existing environment domain denylist still applies before source execution. Persistent domain/person exclusions are also checked before searches; email exclusions filter returned/stored contacts and gate verification. Known retained addresses for a suppressed person are also suppressed. A suppressed person with no known email cannot be safely mapped to every address in an unrelated directory; supply an email target for address-wide removal.

The operator-only `POST /api/admin/discovery-suppressions` accepts one of:

```json
{ "kind": "domain", "value": "example.org" }
{ "kind": "email", "value": "person@example.org" }
{ "kind": "person", "value": "Example Person", "domain": "example.org" }
```

Use the existing `ADMIN_EXPORT_TOKEN` Bearer authentication. An Origin header, if supplied, must match the app. The same request body with DELETE removes a suppression. There is intentionally no public endpoint letting one user globally suppress somebody else. Match-containing saved snapshots are removed; unrelated owners' searches are preserved. Suppression hashes persist until the operator removes the exclusion. Public opt-out requests go through the operator's configured privacy contact; no impersonation-prone automatic ownership claim is accepted.

## Optional Reacher backend

`VERIFICATION_REACHER_ENABLED` defaults false. Configure an operator-controlled fixed HTTPS `REACHER_URL`, or explicit loopback HTTP for local self-hosting. The caller can supply only an email and mailbox-check opt-in, never an endpoint or proxy. `REACHER_API_KEY`, if set, is sent as the Authorization value exactly as configured. Redirects are forbidden; the8s call and64KB response are bounded. The trusted configured backend may have its own network/retention policies; arbitrary website and MX destinations continue to use public-network protections.

The adapter follows Reacher's documented [v0 endpoint](https://docs.reacher.email/advanced/openapi/v0-check_email.md). No Reacher service is provisioned or contacted during ordinary discovery. With a mailbox-check opt-in, it is selected ahead of the local SMTP path when enabled; no automatic proxy or alternate backend fallback occurs. Domain routing checks still run first and gate any mailbox operation.

Backend acceptance/rejection is presented as `reported_accepted`/`reported_rejected`; catch-all and unknown remain separate. These reports never become verified identity or guaranteed delivery. Reacher-only acceptance/rejection leaves KnockMail's definitive mailbox conclusion unknown; accept-all remains accept-all. Controlled adapter/engine fixtures cover malformed, mismatched-address, failure and inconclusive responses. Live port25 operation and a real Reacher deployment require operator configuration and were not claimed by the contact benchmark.

## Validation and deployment boundary

Unit/API tests cover consent, owner isolation, deduplication, TTL/cascades, erasure fencing, suppression, queue capacity/leases, cancellation, provider failures/concurrency, pacing and Reacher parsing. Browser checks cover optional controls, preliminary evidence, result completion, cancellation, saved-data deletion and320px/theme reflow. The same-ten real-company benchmark keeps HasData off, uses a new ignored database and reports source attribution without silently substituting people or inferring addresses. Infrastructure changes do not manufacture missing public data or establish statistical accuracy.

The optional Python Crawl4AI runtime still needs separate provisioning in a Node-only deployment. Keep authentication secrets, backend keys, retained databases, backups and benchmark artifacts out of Git. No deployment, new account integration or automatic outreach is part of this architecture implementation.

Additional source evaluation and exact Bluesky limits are documented in [free public sources](research/FREE_PUBLIC_SOURCES.md).

## Optional early completion

`fast:true` cancels only the company-crawl child signal after a qualifying candidate appears. Caller cancellation still cancels the complete operation. Optional provider signals remain parent-scoped and finish normally. Full search quotas/suppression/MX checks still apply. Fast-mode and thorough jobs use distinct fingerprints;older jobs remain thorough. The UI defaults fast mode on,discloses reduced coverage and can opt out. Results use `coverage.stoppedAfterMatch` plus a partial-search limitation;raw page bodies are not cached. Fast company-page work now has a five-second deadline even without a match;older callers/jobs without fast mode retain the normal longer limits. The deadline covers policy/network waiting and conversion;it does not remove robots pacing,SSRF validation or selected providers' own limits. Budget expiry is an explicitly partial result (`coverage.timeBudgetReached`),distinct from caller cancellation. Eligible full pages enter a serial local conversion pipeline while subsequent pages load,with at most one active job per search and the existing shared worker capacity. A failed conversion is not retried;standard evidence is preserved.
