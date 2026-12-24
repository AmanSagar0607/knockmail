# Technical feasibility

Assessment: a persistent waitlist is straightforward within the existing app; evidence-backed discovery is feasible but coverage and quality remain unmeasured. No guarantee of finding an address is justified.

- Public company pages may contain no email or no reliable person match. Pattern inference must remain labeled and must have real domain evidence.
- Company-name resolution is ambiguous. Require domain confirmation instead of treating a resolvable guessed domain as correct.
- Syntax and MX checks indicate infrastructure, not a deliverable personal mailbox. DNS failures need separate transient/unknown outcomes.
- SMTP checks can be blocked or inconclusive, especially with accept-all or defensive servers. [Reacher's README](https://github.com/reacherhq/check-if-email-exists) explicitly requires outbound port 25 for its Docker path. Actual host egress and reputation must be tested on the selected infrastructure; no provider-specific restriction is asserted here.
- Long crawls and SMTP are unsuitable for unbounded request handlers. Measure budgets before introducing workers. A single persistent Docker host and an ephemeral/serverless deployment need different storage choices.
- No mandatory API fee does not mean zero operating cost. Hosting, bandwidth, email administration and abuse prevention remain real costs.

Before Phase 01, approve a small corpus of public professional examples and measure exact-person evidence matches, false matches, no-result outcomes and latency. Do not scrape large contact datasets as a benchmark.
