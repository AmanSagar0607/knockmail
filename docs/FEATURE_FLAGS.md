# Release configuration contract

Proposed only: `.env.example` has no effect on the current starter.

Configuration must be server-only, typed and validated. Accept only literal `true`/`false`; never use string truthiness. Missing mode defaults to `waitlist`; missing flags default false except waitlist true. Invalid explicit values must fail startup rather than promote public access.

| Mode | Effective behavior |
| --- | --- |
| waitlist | Waitlist only; product tools/API/MCP denied |
| private_beta | Enabled tools for authenticated, explicitly approved identities |
| public_beta | Enabled public tools with beta messaging |
| public | Enabled production tools |
| maintenance | Maintenance page; mutations and external operations denied |

Precedence must be maintenance denial, mode restrictions, feature flag, caller authorization/scope, quota, then operation. Navigation must use a sanitized capability projection from the same policy. Direct pages, handlers, server actions and MCP calls must enforce policy too.

FEATURE_MCP controls future product MCP; FEATURE_AGENT_CONTEXT controls a separate context adapter and must never grant contact access. Neither implies FEATURE_PUBLIC_API. Adapters share services rather than necessarily calling public HTTP routes.

Private beta without FEATURE_AUTH and an admission check must fail validation. Workspace requires authentication. A flag outside an eligible release mode must remain ineffective. A flag for an unimplemented feature must never advertise availability. Disabling waitlist in waitlist mode should leave an informational page without signup. Admin export needs independent admin authorization.

Environment changes require restart/redeployment. A future dynamic provider must preserve the validated effective-capability interface. Tests must cover modes, flags, auth and denial through alternate entry points.
