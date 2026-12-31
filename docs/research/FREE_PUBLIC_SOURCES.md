# Additional free public sources

Reviewed 2026-12-31 for named work-email discovery after the same-ten snippet experiments. Goal: an additional permitted public evidence source without a paid API or new credentials. This is not a claim that a source contains the selected recruiters.

| Source | Primary documentation / observed constraint | Decision |
| --- | --- | --- |
| Bluesky public AppView | [API reference](https://endpoints.bsky.app/) exposes public reads; [rate guidance](https://bsky.network/docs/rate-limits/) recommends the cached public host for web use. Anonymous actor search was observed returning200; schema includes displayName, description, labels and pagination. | Implemented: one fixed-host profile search, no key, account session or paid fallback; explicit separate consent. Best fit for immediately available general-person public biographies, not proven best recruiter coverage. |
| GitHub/GitLab public profiles | [GitHub public user API](https://docs.github.com/en/rest/users/users) returns only the user-selected public email; [GitLab users](https://docs.gitlab.com/api/users/) supports name/public-email search. [GitHub quota](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) is60 anonymous requests/hour; search has tighter limits. | Already integrated; no new source. Recruiters may not have public developer accounts; do not mine commits/private emails. |
| ORCID | [API guidance](https://info.orcid.org/ufaqs/what-are-the-api-limits/) limits the free Public API to non-commercial use; [institution lookup](https://info.orcid.org/ufaqs/how-do-i-find-orcid-record-holders-at-my-institution/) notes most emails are private. | Research-oriented, weak recruiter fit and additional use restrictions; not adopted for this app. |
| SearXNG | [Search API](https://docs.searxng.org/dev/search_api.html) supports JSON only when the operator enables it; many public instances disable formats. | A separately operated instance could add search coverage, but no authorized instance is configured. Do not rotate public instances or bypass403/429. |
| Common Crawl / email-pattern inference | Earlier [engine research](DISCOVERY_ENGINE_PLAN.md) covers terms and evidence limitations. | No personal-contact harvesting integration, address inference or masked-address reconstruction. |

## Implemented Bluesky policy

The separate unchecked finder option sends only the full name to `https://public.api.bsky.app/xrpc/app.bsky.actor.searchActors`, with a quoted full-name query and `limit=10`. No key or login is sent. One request,4.5s deadline,128KB response limit, no redirects/retries/pagination. Existing authenticated finder release controls, suppression, request quotas, concurrency and cancellation apply. Provider rate limits are reported without bypass or paid fallback; hosting/network resources still have their own costs.

A result requires an exact normalized public display name, a public biography, a valid handle, no returned visibility/moderation labels, and a single explicitly published exact-company-domain address with compatible name spelling. The record supplies profile-owner context; it does not establish real-world identity. Personal emails, other people, different employers, ambiguous multiple addresses and masks are excluded. Existing HasData/TinyFish response limits remain unchanged. The profile URL and timestamp are retained in evidence; observation time is not publication or employment recency.

`bluesky:true` is independent of `publicProfiles:true` and defaults absent/false, including old durable jobs. Provider choices participate in job/in-flight deduplication. Results report Bluesky under `profiles` with reviewed/matched/skipped/partial/unavailable details and `provider:bluesky`, `thirdParty:true`. This is public-profile evidence, not a search snippet, verified identity or mailbox acceptance. A cached upstream biography can be stale. No posts, feeds, followers, messages or external links are fetched; all normal retention/erasure rules apply. Bluesky may retain server-side query/access logs under its own policies.

## Evaluation

The same fixed ten people/company domains are tested through the actual application on a new isolated database, HasData and developer profiles disabled, TinyFish/Crawl4AI/Bluesky enabled, normal quotas unchanged. Benchmark output remains ignored/local and reports actual email-source attribution, source failures and cleanup. Adding a source does not guarantee additional matches; report negative findings without substituting people.

Observed result:2/10, both TinyFish third-party snippets;Bluesky added0 after reviewing88 public profiles across10 requests. None of the remaining eight was recovered. All ten jobs completed first attempt; saved-data erasure succeeded and no test users, contacts or jobs remained. This source is available as an optional integration but has not demonstrated incremental recruiter coverage on this sample.

Follow-up captured-response diagnosis found that Bluesky often returns unrelated first-name matches even for quoted full-name queries. Quotes are a request constraint, not a guaranteed provider-side exact filter. The local exact display-name and email filters remain authoritative. Null biographies are now reported as absent rather than malformed profiles. No additional Bluesky recall is claimed from query quoting.
