# KnockMail

A free, open-source professional email discovery project, initially built for job seekers. Licensed under [MIT](LICENSE). The finder is in development; this release is the self-hostable waitlist.

## Run locally

Use Node 24.4+ and pnpm 12.30.1. Copy .env.example to .env.local and run pnpm dev. Existing dependencies are preserved; Three.js supports the user-requested Fuzzy Critter artwork.

Checks: pnpm lint, pnpm typecheck, pnpm test, pnpm test:e2e, pnpm check:docs, pnpm build.

Production signup requires HTTPS APP_ORIGIN and PRIVACY_CONTACT_EMAIL. SQLite needs a durable local directory. Docker recipes are supplied, but execution remains unverified because the local Docker engine is unavailable.

## Current capabilities

- / redirects to /waitlisted while waitlist mode is active; /wailsited is a compatibility redirect.
- Persistent signup, normalized-email deduplication, privacy consent, bounded requests and abuse quotas.
- /admin manages records, exports CSV, removes signups and changes release mode without redeploying. Admin token remains server-configured and entered into tab memory only.
- Public mode displays a preview, not a functioning finder. Maintenance pauses public operations. Environment maintenance/private-beta pins override admin settings.
- Light/dark themes, shared animation pause/reduced motion and silent Fuzzy Critter artwork.

No email is sent automatically. Signup confirmation promises future launch updates, not immediate delivery. Discovery, beta admission, public developer API and MCP server remain unimplemented.

## Project documentation

[Operations](docs/OPERATIONS.md) ? [Feature policy](docs/FEATURE_FLAGS.md) ? [Product requirements](docs/PRD.md) ? [Architecture](docs/ARCHITECTURE.md) ? [Roadmap](docs/ROADMAP.md) ? [Project officer review](docs/research/PROJECT_OFFICER_REVIEW.md) ? [Third-party notices](THIRD_PARTY_NOTICES.md).

For coding agents: read [AGENTS.md](AGENTS.md), [handoff](docs/agents/HANDOFF.md), then [context manifest](docs/agents/context.json). [AI/MCP design](docs/AI_MCP.md) distinguishes repository context sharing from future product tools. There is no live MCP connection.

Passing application checks does not complete hosting, privacy review, backup/restore, retention or public-launch duties. See operations before public deployment.
