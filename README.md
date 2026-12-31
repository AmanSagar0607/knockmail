# KnockMail

A free, open-source professional email discovery project, initially built for job seekers. Licensed under [MIT](LICENSE). The core MVP includes authenticated email discovery, domain search and independent address verification, alongside waitlist and release administration.

## Run locally

Use Node 24.4+ and pnpm 12.30.1.

```sh
pnpm install --frozen-lockfile
pnpm setup:local
pnpm dev
```

Open http://localhost:3000, create an account, then use the finder, domain search or verifier. Core discovery needs an official domain and works without an LLM or paid API.

Setup copies .env.example into an ignored .env.local only when no local environment exists, generates missing authentication/admin credentials and migrates the account tables in SQLite. Reruns preserve credentials, existing release settings and records. Nonempty credentials shorter than 32 characters must be corrected manually. The admin token stays in your ignored environment file; enter it at /admin when needed. Never commit local environment files. Existing dependencies and the Three.js artwork are preserved. See [Operations](docs/OPERATIONS.md) for deployment and database procedures.

Checks: pnpm lint, pnpm typecheck, pnpm test, pnpm test:e2e, pnpm check:docs, pnpm build.

Production signup requires HTTPS APP_ORIGIN and PRIVACY_CONTACT_EMAIL. SQLite needs a durable local directory. Docker recipes are supplied, but execution remains unverified because the local Docker engine is unavailable.

## Current capabilities

For free local sitemap discovery and Markdown extraction in the email tools, see [Crawl4AI setup](docs/DISCOVERY.md#local-crawl4ai-and-sitemap-discovery).

Enable `FEATURE_COMPANY_SEARCH=true` alongside the finder to look up company websites through Wikidata. Choose **Search companies** in the finder and review the source before selecting a domain. See [discovery limits](docs/DISCOVERY.md).

For optional Google snippets in Email Finder, set `HASDATA_API_KEY` in the ignored local environment file using a dedicated [HasData free account](https://hasdata.com/apis/google-serp-api). Restart the server and select **Include Google snippets via HasData**. Without a key the default finder works independently. The app limits this source to six attempts per 24-hour window per database. See [source limits](docs/DISCOVERY.md).

The separate [Python snippet tutorial](examples/hasdata/README.md) includes offline fixtures and CSV lookup. Its live requests use separate credits from the same balance if you reuse a key.

- / redirects to /waitlisted while waitlist mode is active; /wailsited is a compatibility redirect.
- Persistent signup, normalized-email deduplication, privacy consent, bounded requests and abuse quotas.
- /admin manages records, exports CSV, removes signups and changes release mode without redeploying. Admin token remains server-configured and entered into tab memory only.
- Public/public-beta mode opens enabled tools behind account login. Maintenance pauses public operations. Environment maintenance/private-beta pins override admin settings.
- /email-finder discovers published addresses associated with a supplied name and official domain.
- /domain-search finds published addresses on a bounded set of official website pages, with evidence, filters, pagination, copying and inline verification.
- /email-verifier checks syntax, mail routing, disposable-domain and role-address signals independently. Optional SMTP checks require operator enablement and user opt-in.
- Light/dark themes, shared animation pause/reduced motion and silent Fuzzy Critter artwork.

No email is sent automatically. Signup confirmation promises future launch updates, not immediate delivery. Mailbox deliverability is not established by public evidence or DNS. Beta admission, password-reset delivery, bulk tools, public developer API and MCP server remain future scope.

## Project documentation

[Operations](docs/OPERATIONS.md) | [Feature policy](docs/FEATURE_FLAGS.md) | [Product requirements](docs/PRD.md) | [Architecture](docs/ARCHITECTURE.md) | [Roadmap](docs/ROADMAP.md) | [Project officer review](docs/research/PROJECT_OFFICER_REVIEW.md) | [Third-party notices](THIRD_PARTY_NOTICES.md).

For coding agents: read [AGENTS.md](AGENTS.md), [handoff](docs/agents/HANDOFF.md), then [context manifest](docs/agents/context.json). [AI/MCP design](docs/AI_MCP.md) distinguishes repository context sharing from future product tools. There is no live MCP connection.

Passing application checks does not complete hosting, privacy review, backup/restore, retention or public-launch duties. See operations before public deployment.

## Project-wide design and search plans

- [Independent people/company search living document](document.md): supplied proposals, future architecture, delivery gates and implementation status; the first bounded keyword backend is implemented; advanced search remains planned.
- [Design audit and unified UI](DESIGN.md): current layout, token and component decisions.
- [Brand assets and guidance](docs/design/BRAND.md): original identity, character family and delivery scope.

The [indexed search backend](docs/SEARCH_BACKEND.md) now provides authenticated people/company keyword APIs, a real Wikidata ingestion worker and a separate persistent SQLite FTS5 index. Enable `FEATURE_PEOPLE_SEARCH` to use it; `.env.example` keeps the new source collection opt-in. No new people-search UI is included.
