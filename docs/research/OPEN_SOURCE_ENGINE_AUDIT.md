# Preliminary open-source engine audit

Reviewed public repository pages on 2026-12-24. All four named repositories were accessible. License labels below were observed in their current repository pages, not pinned historical releases. No engine was installed or source-audited.

| Candidate | Observed role/license | Fit and unresolved risk |
| --- | --- | --- |
| [email-enrich](https://github.com/waterdoog/email-enrich) | TypeScript discovery; MIT | Closest pipeline reference; page showed only one commit, so maintenance maturity is unproven. Audit attribution and destination handling before reuse |
| [check-if-email-exists](https://github.com/reacherhq/check-if-email-exists) | Rust verification/HTTP backend; MIT | Optional verifier; README requires outbound port 25 for Docker use. Do not make core discovery depend on SMTP |
| [SearXNG](https://github.com/searxng/searxng) | Metasearch; AGPL-3.0 | Optional search source, not an email verifier. Review pinned license terms and operating obligations before adoption |
| [Crawlee](https://github.com/apify/crawlee) | JS/TS crawling; Apache-2.0 | Candidate for bounded crawling, not an email engine. Disable evasion-oriented capabilities and review runtime footprint |

Commit histories on the other repositories show established activity, but last release dates, response times and vulnerability state were not established. Stars are not a security or maintenance assessment.

Before adoption: pin a revision, read its actual license and notices, inspect dependencies/advisories, review DNS/redirect/timeout behavior, test wrong-person attribution and benchmark controlled fixtures. A library's upstream behavior must not override KnockMail's public-source and no-bypass rules. Retain adapter boundaries so engines can be replaced. Final engine selection remains open.
