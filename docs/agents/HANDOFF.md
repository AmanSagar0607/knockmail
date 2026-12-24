# Coding-agent handoff

Reviewed 2026-12-24. Verify current repository state; this is a snapshot.

## Intent and scope

Read root AGENTS.md, this file and context.json. Build a free, self-hostable Hunter alternative starting with job seekers. The supplied brief authorizes research/documentation/planning and reserves product implementation for approval. The latest request adds MCP/AI-agent compatibility and insight sharing. Its final “and” is unfinished; do not invent another requirement.

## Observed implementation

Next.js starter homepage and metadata, Base UI/Nova components and light/dark CSS tokens. No waitlist, persistence, engine, auth, REST or MCP server. Existing application/dependency modifications predated this review and must be preserved.

## Review changes

Product, phase, design, release, privacy/security and preliminary research documents; proposed environment contract; portable handoff and MCP design. README and AGENTS guidance updated. No product runtime behavior changed and no external agent contacted.

## Checks

`npm run lint` ran before documentation edits and failed with two existing react-hooks/set-state-in-effect errors: src/components/ui/carousel.tsx:98 and src/hooks/use-mobile.ts:14. Build, browser behavior, accessibility and engine benchmarking have not been verified in this review. Do not represent these as passing.

Final automated Markdown-link/JSON validation and `git diff --check` were attempted, but the command runner failed to start with `helper_unknown_error: setup refresh had errors` on two attempts. These final checks remain unverified and must be rerun when the runner is available.

## Findings and next action

Hunter is a professional-contact/outreach platform, not e-commerce, and currently offers MCP. Preserve Base UI/Nova and Geist initially. Prefer shared TypeScript services; choose storage after deployment. Discovery method and mailbox validity must remain separate. No mandatory LLM is needed.

Review ROADMAP before authorizing product implementation. Resolve license, hosting/storage, identity, retention and whether context MCP should precede product MCP. Later explicit user authorization supersedes this planning boundary.

After material changes update this file and context.json with scope, files, actual checks/results, unresolved decisions and next authorized step. Do not include credentials or personal records.
