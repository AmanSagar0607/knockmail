# Domain search

The authenticated main application includes /domain-search and the internal POST /api/domain-search web adapter. It returns addresses actually published on a bounded set of public company pages, including role addresses and other unclassified addresses.

## Use and access

Enable FEATURE_DOMAIN_SEARCH in public_beta or public mode. The tool has its own release gate, server-side session, same-origin POST policy, shared-service identity requirement and persistent quotas. The request proxy returns 404 before a disabled page streams. Production requires HTTPS APP_ORIGIN and PRIVACY_CONTACT_EMAIL.

The account page and Email tools navigation expose enabled tools only. When only domain search is enabled, the homepage opens it. The local npm run preview:discovery preview enables finder, verifier and domain search together on loopback port 3102 with a separate database.

Input is one official domain, optionally as an HTTPS root URL. Internationalized domains are normalized to ASCII. Paths, queries, credentials, IP literals, internal names, nonstandard ports and caller-supplied crawl/mailbox options are rejected. Company-name resolution is a separate future feature.

## Findings and evidence

Each result contains its published address, address domain, publicly_found discovery method, source URLs, nearby text, observed timestamps and checked timestamp. Identical normalized addresses merge source evidence. Local-part case is preserved because different variants may represent different mailboxes. At most three evidence excerpts are retained per address.

Role-address classification is a heuristic based on common aliases such as support or sales. Other addresses are labeled unclassified. The tool does not infer names, jobs, owners or guessed addresses. On-domain and subdomain email addresses are eligible when published on the checked website. Off-domain addresses, scripts, templates, comments and hidden markup are excluded. Contact addresses in visible footers and navigation are included. The single-person finder retains its stricter full-name association rules.

Domain search does not perform MX or SMTP checks. Every returned mailbox remains not_checked. A separately gated verifier can be opened inline for a chosen result. It preserves public-source evidence and keeps the address out of URLs and browser storage.

## Limits and coverage

The finder and domain search now share src/server/network/public-site.ts for robots policy, pacing, bounded traversal, source tracking and failure handling. The HTTPS adapter retains public-DNS validation and IP pinning with original-host TLS checks.

| Bound | Domain search |
| --- | --- |
| Scheme and port | HTTPS, 443 |
| Web hosts | Confirmed domain and its www host |
| Content pages attempted | 8 |
| Link depth | 2 |
| HTTP requests including robots/redirects | 12 |
| Redirects per resource | 2 |
| Response body | 384 KiB, identity encoding only |
| Individual request including DNS | 4 seconds |
| Entire service search | 20 seconds |
| Returned addresses | 25 |
| Evidence excerpts per address | 3, at most 240 characters each |
| Concurrent domain searches | 2 per Node process |
| Global quota | 6/minute and 100/day |
| Domain quota | 4/hour |
| Account quota | 10/hour |
| Optional trusted-IP quota | 10/hour |

The search follows relevant team/contact/about/profile links and bounded fallback paths. A public www fallback is attempted when the initial home page fails. No authentication, CAPTCHA solving, JavaScript execution, arbitrary off-site crawling or unbounded batches are provided. robots.txt is checked before every page and redirect destination, with fail-closed errors and declared pacing.

Results report pages checked and attempted, page/result caps and incomplete coverage. An empty result is distinct from a wholly unavailable or timed-out search. No claim is made that the returned count is the company's entire directory. Missing pages, robots restrictions, compression requirements and budget limits can leave partial results.

Filtering and ten-result pagination operate on the returned list in browser memory and do not initiate new crawls. Copying is a user action. No CSV/bulk export is implemented.

## Privacy and operator controls

Queries, pages and contact results are not persisted in application storage or logs. Quotas use keyed hashes of target domains, account IDs and configured trusted IPs. Counters expire within 24 hours and later requests remove expired rows. The existing DISCOVERY_BLOCKED_DOMAINS list suppresses domain search and its subdomains, as it does for the other contact tools. Source-removal reports can be sent to the operator's privacy contact.

SQLite quotas coordinate only processes sharing the same database. Independent replicas need shared infrastructure before deployment. The local preview retains its own isolated account database and process-generated auth secret.

## Checks

Synthetic public-page fixtures cover footer/role addresses, multiple contacts, Unicode domains, deduplication, name-attribution preservation, hidden/off-domain exclusions, robots denial, second-level traversal, private/off-site candidate rejection, cancellation, empty results and result/page bounds.

Shared-service and API tests cover feature/release policy, persisted maintenance, identity, origin, suppression, strict input, trusted proxy checks, shared quotas and non-retention.

The isolated browser suite covers login redirects, the real invalid-domain API path, evidence, filters, pagination, actual returned counts, copy, inline verification, cancellation/failure recovery and 320/768/1366px layouts in both themes. Published-address success cards use clearly synthetic reserved-domain fixtures. They do not establish live-person search accuracy.

Run npm run test:e2e:domain-search. KNOCKMAIL_COMPILED_TESTS=true uses the existing compiled local-test fallback for Windows development-cache errors. This serves local HTTP with development policy. Production release prerequisites are tested separately. No real mailbox is probed by domain search.
