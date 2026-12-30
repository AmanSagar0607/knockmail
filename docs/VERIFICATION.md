# Email verification

The main application includes /email-verifier and the internal POST /api/email-verifier web adapter. Discovery results can open the same verifier inline. This checks an address supplied by the user. It is separate from account email confirmation and never sends a verification email.

## Access and release controls

Enable FEATURE_EMAIL_VERIFIER with public_beta or public release mode. A valid server session is required by the page and API. The shared verification service also requires a server-validated user ID and enforces release policy, operator suppression, quotas and concurrency.

Waitlist, private-beta and maintenance modes deny this feature. The request proxy returns 404 before a disabled page starts streaming. Production requires HTTPS APP_ORIGIN and PRIVACY_CONTACT_EMAIL. The existing DISCOVERY_BLOCKED_DOMAINS operator list also suppresses verification for those domains and subdomains.

The local npm run preview:discovery preview enables both email tools on loopback port 3102 and uses its existing isolated preview database. The original port 3000 waitlist release remains unchanged.

## Checks and result meanings

| Check or result | Meaning |
| --- | --- |
| Syntax | Supported ASCII local part, normalized internationalized domain, address/local-part length limits |
| MX | Public mail hosts are published. Their existence does not confirm a mailbox |
| Implicit MX | No explicit MX exists, but the domain has public A/AAAA addresses to use as SMTP fallback |
| Null MX | The domain explicitly declares that it does not receive email |
| Disposable domain | Membership in a pinned offline snapshot, including matching subdomains |
| Role address | A heuristic for shared local parts such as support or sales |
| not_checked | No mailbox probe was performed |
| verified | SMTP accepted this recipient and explicitly rejected a random comparison recipient. The UI labels this “Accepted by mail server” |
| invalid | Supported syntax failed, a domain has no usable mail route, or SMTP explicitly rejected the recipient with an address-specific enhanced status |
| accept_all | SMTP accepted the requested address and a random comparison address. This particular mailbox could not be confirmed |
| unknown | Unsupported address forms, temporary DNS/SMTP failures, restrictions, policy rejections or an inconclusive comparison |

Every response includes checkedAt, the independent checks and limitations. Published discovery evidence and verification findings remain separate. Syntax/MX checks never produce verified. Disposable and role signals do not change a working mailbox into an invalid result.

Non-ASCII local parts, quoted local parts and address literals are currently unsupported and return unknown rather than a false invalid claim. Missing MX alone is not invalid because SMTP permits implicit MX. Conflicting null-MX records are inconclusive. Temporary DNS failures and SMTP greylisting are unknown. A generic 550 policy rejection is not sufficient to invalidate a recipient.

No result establishes identity, ownership, consent, inbox placement or guaranteed future delivery.

## Optional mailbox checks

VERIFICATION_SMTP_ENABLED defaults to false. Syntax, routing and domain signals work without SMTP and without paid APIs or an LLM.

To enable mailbox probing, the operator must configure a public VERIFICATION_SMTP_HELO hostname and VERIFICATION_SMTP_FROM address they control, allow outbound port 25 and enable the SMTP flag. Each user must additionally select “Include a mailbox check”. There is no automatic probing from a discovery result.

VERIFICATION_SMTP_REQUIRE_TLS defaults to true. The client upgrades using STARTTLS when advertised, validates the MX hostname certificate, then repeats EHLO. With TLS required, it sends no address to a server that lacks STARTTLS. An operator can explicitly allow plaintext for servers without STARTTLS by setting this option false. TLS handshake or certificate failures never fall back to plaintext.

The protocol is limited to a greeting, EHLO, optional STARTTLS, MAIL FROM, RCPT TO, RSET, a second envelope with a random recipient on the same domain, and QUIT. It never sends DATA, AUTH, VRFY, EXPN, message content or attachments. Address-specific 5.1.1/5.1.3 recipient rejections can be invalid. Sender rejection and policy responses remain unknown.

All DNS answers for a mail host must be public. A checked numeric IP is pinned to the connection on port 25. TLS retains the original MX hostname. Loopback, private, metadata, link-local, reserved and mapped addresses are excluded by the existing public-address validator.

| Bound | Current value |
| --- | --- |
| Entire check | 20 seconds |
| DNS stage | 6 seconds |
| Mail-host address lookup | 2 seconds |
| MX destinations resolved | 3 |
| SMTP connections attempted | 2 |
| Connection timeout | 2.5 seconds |
| TLS/reply timeout | 3 seconds |
| Reply line | 1 KiB |
| Multiline reply | 8 KiB and at most 40 lines |
| Total SMTP replies | 64 KiB |
| Concurrent checks | 2 per Node process |
| Global quota | 30/minute and 500/day |
| Account quota | 40/hour |
| Target domain | 12/hour |
| Address | 6/hour |
| Optional trusted-IP quota | 40/hour |
| SMTP-specific global quota | 2/minute and 30/day |
| SMTP-specific account quota | 10/day |
| SMTP-specific domain quota | 3/hour |
| SMTP-specific address quota | 2/day |

SMTP checks can remain unknown on hosting platforms that block outbound port 25, on servers that greylist probes or when a recipient is evaluated only after message submission. The application does not attempt to evade these restrictions. Legacy HELO-only servers and SMTPUTF8 mailboxes are not supported.

## Offline domain signals and data handling

The bundled disposable-domain list contains 12,730 domains from disposable-email-domains at revision 5eb01f8b3f0a3b350f0a6100a70e99347e38e656. Its upstream CC0-1.0 dedication is preserved alongside the data. Revision, retrieval time and source URL accompany results. Listed and unlisted are fallible observations about this snapshot. Neither implies that an address is valid, permanent, safe or fraudulent.

scripts/update-disposable-domains.mjs refreshes the deliberately pinned snapshot after its revision/license have been reviewed. It does not fetch a new list during a user request. Role-address names are a small documented heuristic in verification/signals.ts.

Submitted addresses and verification results are not stored in application tables by default and are not logged. Operator-enabled storage requires explicit user consent and a bounded retention period, with owner-scoped review/deletion. The optional Reacher adapter also requires operator configuration and a user mailbox-check opt-in; backend reports remain distinct from verified identity or delivery. See [Discovery architecture](DISCOVERY_ARCHITECTURE.md). Account data is separate. SQLite counters store keyed hashes of account IDs, addresses, domains and optional trusted IPs. Counters expire within 24 hours and are removed by later requests. Raw SMTP replies are bounded and discarded. DNS providers and contacted mail servers may keep their own logs.

## Verification and limits of testing

Unit fixtures cover syntax/IDN/length cases, null/implicit MX, transient failures, private/mixed DNS answers, disposable and role signals, SMTP acceptance, explicit rejection, accept-all, policy/greylist uncertainty, STARTTLS failure, response budgets, cancellation, quotas, origin and identity.

Default connector tests assert a numeric public IP on port 25, SNI for the MX hostname, certificate verification and no address transmission after certificate failure. SMTP tests use scripted streams and mocked connectors. No real person's mailbox was probed.

Authenticated browser tests cover the real invalid-syntax API path, both outcome families, opt-in behavior with operator SMTP enabled, cancellation, failure recovery, discovery integration, safe return destinations and reflow at 320/768/1366px in both themes. Success SMTP browser cards use synthetic fixtures.

Run npm test, npm run typecheck, npm run lint and npm run test:e2e:verification. Set KNOCKMAIL_COMPILED_TESTS=true for the established Windows compiled-test fallback. Set KNOCKMAIL_SMTP_UI_TEST=true for the separate operator-enabled UI test. No external SMTP is contacted by either browser suite.

The live DNS smoke check for the reserved example.org domain returned null MX, which the implementation supports. Real SMTP deliverability, physical-device performance and a complete accessibility audit remain unverified.

The protocol behavior follows [SMTP RFC 5321](https://www.rfc-editor.org/rfc/rfc5321), [null MX RFC 7505](https://www.rfc-editor.org/rfc/rfc7505) and [STARTTLS RFC 3207](https://www.rfc-editor.org/rfc/rfc3207). The offline list and license are linked from the result metadata and [third-party notices](../THIRD_PARTY_NOTICES.md).
