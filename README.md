# KnockMail

A free, open-source professional email discovery project, initially built for job seekers. Licensed under [MIT](LICENSE). The core MVP includes authenticated email discovery, domain search and independent address verification, alongside waitlist and release administration.

## Run locally

Use Node 24.4+ and pnpm 12.30.1. Copy .env.example to .env.local, generate a unique BETTER_AUTH_SECRET of at least 32 random characters, run pnpm exec auth migrate, then run pnpm dev. See the authentication procedure in docs/OPERATIONS.md. Never commit local environment files. Existing dependencies are preserved; Three.js supports the user-requested Fuzzy Critter artwork.

Checks: pnpm lint, pnpm typecheck, pnpm test, pnpm test:e2e, pnpm check:docs, pnpm build.

Production signup requires HTTPS APP_ORIGIN and PRIVACY_CONTACT_EMAIL. SQLite needs a durable local directory. Docker recipes are supplied, but execution remains unverified because the local Docker engine is unavailable.

## Current capabilities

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
