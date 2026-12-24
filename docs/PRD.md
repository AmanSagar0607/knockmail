# Product requirements

Status: proposed; product features require approval under the supplied brief.

## Phase 00

The homepage must explain the audience, problem, open-source intent and upcoming functionality without implying it already works. Signup must validate server-side, deduplicate atomically, persist across restarts, limit abuse, offer accessible success/error states, record privacy-notice version and consent where applicable, and optionally record referral source. Export must be admin-only. A GitHub link must use a real approved repository URL.

Acceptance must cover concurrent duplicates creating one record, invalid input, idempotent retries, shared rate limits across replicas, unauthorized export denial and storage failure with preserved input. Disabled features must be inaccessible through direct URLs and backend requests.

## Phase 01

Input must accept full name and official domain or company name. Ambiguous company resolution must ask for confirmation. Output must include any matching email, domain, discovery method, public source URLs, checked time, independent check results and limitations. No result is a valid outcome.

Discovery method must distinguish `publicly_found` from `pattern_inferred`. Verification must separately distinguish `verified`, `invalid`, `accept_all`, `unknown` and `not_checked`. Syntax/MX checks must never imply mailbox ownership or guaranteed delivery. These names are a proposed contract, not existing types.

Acceptance must cover wrong-person matches, ambiguous companies, missing MX, temporary DNS failures, accept-all servers, non-ASCII names, inferred-only results and absent public evidence. Measure quality against reviewed authorized examples; do not invent accuracy numbers.

## Agent integration and feedback

Agents must receive the same evidence and uncertainty as humans, with server-side permissions, quotas and feature gates. Technical context sharing and contact discovery must have separate scopes. See [AI/MCP](AI_MCP.md).

Feedback should start as an optional category and message, avoiding contact-search contents. Metrics should count genuine events while minimizing retained personal information.
