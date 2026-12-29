# Release policy

Implemented in server config-schema/config/runtime-config and the SQLite site_settings record. Server startup validates environment values. Raw config includes secrets and must never be sent to client components.

Missing mode defaults waitlist. Missing flags default false except FEATURE_WAITLIST=true. Explicit malformed values fail startup. Boolean strings must be literal true/false. Private beta requires FEATURE_AUTH, and workspace requires authentication; account login is implemented, but beta admission remains unavailable.

## Precedence

1. APP_RELEASE_MODE maintenance/private_beta pins override stored admin mode.
2. Otherwise, saved admin mode overrides the environment default.
3. Effective mode plus environment feature flag and implementation registry determine availability.
4. Production collection additionally requires HTTPS APP_ORIGIN and PRIVACY_CONTACT_EMAIL.
5. Each operation applies its authorization, request validation and abuse limits.

WAITLIST, EMAIL_FINDER, EMAIL_VERIFIER and DOMAIN_SEARCH are implemented. It is available only in waitlist mode with FEATURE_WAITLIST=true and deployment requirements satisfied. The three contact tools require their own flag, public/public_beta mode, deployment requirements and a valid user session. Other flags cannot launch missing tools. Missing routes return404. No UI-only gate is relied upon.

## Modes

- waitlist: home redirects to /waitlisted; enabled signup accepts bounded requests.
- public/public_beta: opens enabled contact tools, or the product preview when all tool flags are off; no waitlist signup.
- private_beta: restricted informational experience; real admission remains unimplemented.
- maintenance: paused public operations and signup; export/removal denied.

## Admin release control

/admin and authenticated /api/admin/settings manage waitlist/public/maintenance overrides. Changes persist in the same local SQLite file and take effect on the next server request, without rebuild/redeploy. Version checks reject stale writes with409. Browser tabs already showing a page need navigation/reload; backend requests always recheck mode.

Environment flags cannot be enabled from the admin UI. An environment maintenance/private-beta pin cannot be cleared from admin. Admin settings remain accessible during admin-selected maintenance so the operator can restore service; they expose no secret values. Database/settings failure closes visitor operations.

Environment edits require restart/redeploy. Production signup uses an exact browser-Origin match. Optional trusted-IP extraction requires a proxy that overwrites x-real-ip and blocks direct app access. Admin export/removal use an independent bearer credential.

FEATURE_MCP and FEATURE_AGENT_CONTEXT remain future flags. Neither grants discovery, API or file access. See AI_MCP.md for the proposed interface.
