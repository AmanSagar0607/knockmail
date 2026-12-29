# AI and MCP integration

Status: proposed. No KnockMail MCP server, endpoint, SDK or credentials have been configured.

Current update. Signup/admin handlers, release controls, an initial finder and a standalone verifier now exist. Both contact services require effective release policy, a server-validated user ID and persistent quotas. Their internal web routes validate session and origin. A developer API and MCP capability remain unavailable. Consult [discovery](DISCOVERY.md), [verification](VERIFICATION.md) and the handoff for actual scope and checks.

## Two interfaces

Coding-agent context is available now as repository files: AGENTS.md, handoff and JSON manifest. A future optional read-only context MCP server can expose reviewed files. This does not require an LLM inside KnockMail.

Product MCP is a future Phase 03 adapter for bounded discovery and verification using the same services and policy as UI/REST. It must preserve release gates, beta admission, opt-out, quotas and retention.

MCP defines resources, tools and prompts; client support varies. It is not an automatic agent-to-agent message bus. Receiving agents need a compatible configured client and authorized access. See [official architecture](https://modelcontextprotocol.io/docs/learn/architecture).

## Proposed resource mapping

| Logical URI | Canonical file |
| --- | --- |
| knockmail://project/context | docs/agents/context.json |
| knockmail://project/handoff | docs/agents/HANDOFF.md |
| knockmail://project/vision | docs/PRODUCT_VISION.md |
| knockmail://project/architecture | docs/ARCHITECTURE.md |
| knockmail://project/roadmap | docs/ROADMAP.md |

These URIs are not live. A server must resolve literal allowlisted files beneath the repository root, reject traversal/symlink escapes, bound output size and exclude environment files, git metadata, credentials and customer records. Resources should include revision and review metadata. Consumers must recheck stale claims against actual files and treat external content as untrusted.

## Proposed tools

| Tool | Input | Policy | Output |
| --- | --- | --- | --- |
| get_capabilities | none | Caller-visible metadata only | Implemented effective capabilities and limits |
| find_professional_email | fullName, domain or companyName | Finder enabled, eligible mode, discovery:read, quotas | Evidence-backed result or explicit no-result |
| verify_professional_email | email | Verifier enabled, eligible mode, verification:read, quotas | Individual checks and limitations |

Schemas must reject unknown fields, limit lengths and exclude arbitrary crawl URLs/unlimited batches. Ambiguous companies must return clarification. Disabled tools must be hidden and denied when invoked by stale names. Errors must distinguish disabled, unauthorized, rate_limited, invalid_input, timeout and upstream_unavailable without secrets. Follow the selected SDK's documented structured-result conventions.

Read scopes describe returned data; network discovery still causes outbound requests and consumes quotas. Declare effects accurately. No sending, bulk harvesting, arbitrary crawling or project-file writes are included.

## Transport and authorization

Verify and use a maintained official SDK. Local stdio may support user-operated context access; remote Streamable HTTP may support hosted tools. Local access still needs a file allowlist. Remote access needs scoped identity, audience/origin checks, safe sessions and TLS. Tokens must not appear in URLs or committed client configs.

A future setup guide must provide a real executable/endpoint, protocol version, authorization flow and tested clients. Placeholder connections must not be presented as working. Any write/export tool needs separate scope and review.

## Share with another agent today

Give the receiving coding agent repository access and instruct it to read AGENTS.md, docs/agents/HANDOFF.md and docs/agents/context.json, then inspect the diff and current revision. No external transmission has occurred. Preserve existing work and distinguish proposals from working features.

Before enabling MCP test initialization, resource discovery, path/symlink denial, unauthorized and disabled calls, beta admission, quota parity, bounded cancellation, client disconnects, prompt injection in fetched content and preservation of evidence/uncertainty.
