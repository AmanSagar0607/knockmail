# Security requirements

Planned controls, not a certification of the starter.

- Fetching must allow only public HTTP(S) destinations on approved ports. Block loopback, private, link-local, metadata, reserved and IPv4-mapped IPv6 destinations. Validate all DNS answers and each redirect; pin validated addresses to connections while preserving TLS hostname checks against rebinding.
- Bound duration, redirects, concurrency, response size including decompression, pages and depth. Respect access restrictions and disallowed robots policies. No CAPTCHA, authentication or anti-bot bypass.
- DNS/SMTP destinations need equivalent address checks. SMTP must be optional, bounded and send no message. Timeouts mean unknown, not invalid.
- Validate inputs server-side. Limits must apply per caller and target across replicas. Trust forwarded IPs only behind a configured trusted proxy.
- Admin export must require admin authorization, be audited and resist CSV formula injection. Signup responses should avoid unnecessary membership disclosure.
- Web mutations must address CSRF. Remote MCP must validate origins, audiences and scoped identity using the chosen SDK's protocol. No arbitrary shell/file tools or token passthrough.
- Logs must redact tokens, email queries and raw source content. Adoption must review pinned dependencies, licenses and maintenance evidence.

Before discovery release, test redirect-to-private, mixed DNS answers, rebinding, oversized/decompressed bodies, cancellation, duplicates and authorization bypass across adapters. This review did not perform a source-level engine security audit.
