# Project officer review: Phase 00 delivery

Reviewed 2026-12-24. Scope approved: baseline lint fixes, release controls and the waitlist. The user subsequently requested a push to GitHub main. Discovery, authentication and a live MCP server remain outside this implementation.

## Delivery decision

Use the existing Next.js modular monolith with Node's built-in SQLite support, avoiding a new paid service or database package. Single-host local persistent storage is the supported target. Do not deploy this SQLite file onto an ephemeral filesystem or share it between independent hosts. Reassess PostgreSQL and shared limits before a multi-host launch.

Node exposes SQLite operations directly; synchronous calls fit the small bounded waitlist workload but occupy the event loop. That tradeoff must be revisited if traffic or exports grow. Minimum runtime is Node 24.4; the actual development checks use the installed Node version. See [Node SQLite documentation](https://nodejs.org/api/sqlite.html).

## Work packages and acceptance

1. Baseline: remove effect-driven derived state, preserve component behavior, pass lint/type checks.
2. Release control: validate configuration at startup, default to waitlist, deny maintenance/private-beta collection and all unimplemented tools regardless of flags.
3. Signup: real SQLite persistence, unique normalized email, recorded notice/consent, bounded validation, origin checks, honeypot and persistent quotas.
4. Operations: bearer-protected CSV export and removal, no sensitive application logging, operator privacy notice/contact, deployment instructions and persistent volume.
5. Assurance: service/route tests, production build and browser checks; report blocked checks honestly. Keep MCP handoff status aligned with actual code.

## Risk register

- **Critical — data loss:** operator must use a durable local volume and verify restore. Docker packaging alone does not verify backups. Mitigation: document a stopped-writer backup process and removal reconciliation after restore.
- **High — abuse:** global/per-address quotas and honeypot reduce submissions, not volumetric attacks. Optional IP limits depend on a trusted proxy that overwrites its header and blocks direct access. Operator must deploy connection/request-rate/body-size limits before public launch. [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Denial_of_Service_Cheat_Sheet.html) recommends controlling resource use and rate limiting as layered protections.
- **High — privacy:** production collection stays closed until HTTPS origin and privacy contact exist. Operator still owns processing basis, jurisdiction-specific notice review, retention, deletion requests and backup expiry. No legal compliance certification is claimed.
- **High — admin secret:** this phase uses one operator bearer credential, not a multi-user admin identity system. Keep it server-side, transmit over TLS, rotate after exposure and restrict endpoint reachability at the proxy.
- **Medium — platform fit:** SQLite quotas coordinate only processes sharing the same local database. Separate replicas need a new shared backend. Long sync exports need pagination/streaming before large-scale use.
- **Medium — email ownership:** signup validates format, not mailbox ownership. Double opt-in and outbound mail are not implemented. Do not add unrelated marketing or send launch updates until operator reviews consent and sending practices.
- **Medium — dependency baseline:** preserve existing dependency versions. No comprehensive dependency/security audit or container-image scan is claimed.
- **Resolved — project license:** remote main contained the owner's MIT LICENSE. It was preserved through a normal merge of the existing histories. Supplied Fuzzy Critter artwork also lists MIT and retains attribution in THIRD_PARTY_NOTICES.md. Package/container dependencies still need their own security review.

## Cost and schedule controls

No paid API or LLM is required. Hosting, storage, backups, monitoring, domains/TLS and future email delivery have real operating costs; no provider quote or calendar estimate has been invented. Use milestone exit checks rather than promising a launch date before deployment decisions.

## Public-launch gate

Owner must set real origin/contact, configure TLS/trusted proxy, create an admin secret if export is needed, choose license and repository link, test backup/restore and removal, review notice/retention, and check both themes/keyboard/assistive technology. Passing application tests does not complete these operational gates. [Next self-hosting guidance](https://nextjs.org/docs/app/guides/self-hosting) is a deployment reference; installed Next guides remain authoritative for this version.

## AI/MCP continuity

Keep repository context readable by any coding agent. Never export customer records as project context. No automatic external sharing or MCP connection occurs. Future product MCP must call the same service policies as UI/API; an enabled flag must never advertise an absent implementation.
