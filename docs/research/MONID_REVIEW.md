# Monid review for KnockMail

Reviewed repository revision [15440571b371b94108b14f24384b289c58eaeb91](https://github.com/monid-ai/monid/tree/15440571b371b94108b14f24384b289c58eaeb91). This is a source/documentation review, not a runtime, security or provider-accuracy audit. No repository scripts, installations, credentials or paid data calls were used.

## Conclusion

Monid is useful as a reference for optional provider integration. It is not a replacement for KnockMail's local crawler and does not provide a free contact database. Keep the guarded TypeScript/Crawlee/Crawl4AI path as the core. Consider a small provider registry inspired by Monid and evaluate TinyFish separately as an opt-in source.

## What is open source

The [repository](https://github.com/monid-ai/monid/tree/15440571b371b94108b14f24384b289c58eaeb91) contains declarative connector definitions, shared schemas/compiler/testing utilities and a generic execution engine. The checked [license](https://github.com/monid-ai/monid/blob/15440571b371b94108b14f24384b289c58eaeb91/LICENSE) is MIT.

The source [runtime configuration](https://github.com/monid-ai/monid/blob/15440571b371b94108b14f24384b289c58eaeb91/deno.json) uses a Deno workspace and JSR/Deno imports. Its credential resolver uses Deno.env. Incorporating the whole engine into Next.js would require an adaptation or a separate service; it is not a tested drop-in Node dependency.

The [direct transport](https://github.com/monid-ai/monid/blob/15440571b371b94108b14f24384b289c58eaeb91/engine/transport.ts) can call a vendor using the operator's credentials. Its hosted relay transport explicitly returns NOT_IMPLEMENTED and says that implementation lives in monid-services. The public connector repository and Monid's [hosted pay-per-use service](https://docs.monid.ai/) must be evaluated separately.

## Useful patterns

| Pattern | Evidence | Potential KnockMail use |
| --- | --- | --- |
| Provider/endpoint definitions | [TinyFish provider](https://github.com/monid-ai/monid/blob/15440571b371b94108b14f24384b289c58eaeb91/connectors/tinyfish/provider.ts) and endpoint files | Describe source capability, auth requirements, allowed destinations and timeouts consistently. |
| Typed request validation | [engine/request.ts](https://github.com/monid-ai/monid/blob/15440571b371b94108b14f24384b289c58eaeb91/engine/request.ts) | Reject undeclared fields and apply defaults without mutating caller input. |
| Offline fixtures plus gated live tests | [TinyFish search tests](https://github.com/monid-ai/monid/blob/15440571b371b94108b14f24384b289c58eaeb91/connectors/tinyfish/endpoints/search/endpoint.test.ts) | Exercise limits, empty results, partial errors and schema changes without spending credits. |
| Explicit usage models | [Hunter email-finder definition](https://github.com/monid-ai/monid/blob/15440571b371b94108b14f24384b289c58eaeb91/connectors/hunterio/endpoints/email-finder/endpoint.ts) | Track provider attempts separately from returned addresses and enforce a zero-paid-provider default. |
| Separate request and run deadlines | [TinyFish fetch definition](https://github.com/monid-ai/monid/blob/15440571b371b94108b14f24384b289c58eaeb91/connectors/tinyfish/endpoints/fetch/endpoint.ts) | Avoid letting a slow optional provider consume the entire interactive search deadline. |

KnockMail already has replay-style synthetic tests, bounded timeouts and common service policy. Reuse the contract idea selectively rather than importing duplicate infrastructure.

## Most relevant connector findings

### TinyFish

Monid defines [search](https://github.com/monid-ai/monid/blob/15440571b371b94108b14f24384b289c58eaeb91/connectors/tinyfish/endpoints/search/endpoint.ts) and [multi-URL fetch](https://github.com/monid-ai/monid/blob/15440571b371b94108b14f24384b289c58eaeb91/connectors/tinyfish/endpoints/fetch/endpoint.ts). Search produces URLs/snippets; fetch supports up to ten URLs in the reviewed contract. They require an API key. The fetch definition reports protected pages as bot_blocked rather than promising access.

The provider file marks these capabilities FREE. However, the upstream [TinyFish pricing page](https://www.tinyfish.ai/pricing) currently describes free Hobby allowances of 500 searches/hour and 1,000 fetched URLs/day, while Builder is paid. Its [search reference](https://docs.tinyfish.ai/tinysearch/reference) also documents API-key authentication and rate-limit errors. Treat the source connector as an integration reference, not authoritative current pricing. No endpoint compatibility or latency has been tested here.

Best experiment: a direct, opt-in TinyFish URL-discovery adapter, with a dedicated free-plan key, strict operator budgets and official-domain filtering. Re-fetch acceptable source pages through KnockMail policy. Disclose third-party query sharing. Do not label snippets as mailbox verification. Avoid a required Monid gateway dependency for this initial experiment.

### Hunter and Apollo

The reviewed [Hunter](https://github.com/monid-ai/monid/blob/15440571b371b94108b14f24384b289c58eaeb91/connectors/hunterio/provider.ts) and [Apollo](https://github.com/monid-ai/monid/blob/15440571b371b94108b14f24384b289c58eaeb91/connectors/apollo/provider.ts) connectors require vendor credentials and describe credit-consuming operations. Open-source adapters do not remove the upstream service charges. These are optional interoperability references, not a free foundation for KnockMail.

## Integration boundaries

Do not substitute Monid's generic transport for KnockMail's public-web adapter. The reviewed direct transport uses manual redirects and timeouts, but reads the complete response with response.text() and does not itself provide KnockMail's DNS pinning or streamed body cap. A connector designed for a fixed authenticated API is a different trust boundary from crawling arbitrary user-supplied company domains.

Keep release flags, authenticated identity, suppression, quotas, cancellation, evidence freshness and independent mailbox checks in the existing service entrypoints. Provider metadata cannot override them. Add no automatic paid fallback. Neither a new router nor a new data provider by itself resolves wrong-person associations.

## Proposed next action

Evaluate a small provider contract plus a separately tested TinyFish search adapter on the existing company corpus. Compare correct matches, wrong-person results, added source coverage, p50/p95 latency and requests per search. Fail closed when the free allowance is exhausted. This remains proposed work; Monid/TinyFish were not installed or connected.
