# Phase 00 operations

## Runtime and local development

Use Node 24.4 or later (Node 24 LTS recommended for this Docker recipe), pnpm 12.30.1 and the existing lockfile. Copy `.env.example` to `.env.local`, adjust values, then run `pnpm dev`. Do not commit the local environment file. Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm test:e2e`.

`APP_ORIGIN` must exactly match the browser's origin. Defaults suit local development. Production signup fails closed unless the origin uses HTTPS and `PRIVACY_CONTACT_EMAIL` is configured. A closed signup does not delete existing records. Production beta/public modes still show the waitlist because no finder exists. Private beta denies signup until a real identity/admission integration is implemented.

## Configuration

- `WAITLIST_DB_PATH`: persistent local database; default `./data/knockmail.sqlite`. Keep directory private and outside public assets.
- `ADMIN_EXPORT_TOKEN`: optional 32–256 non-whitespace characters; unset denies all admin access. Generate a random secret locally, for example `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Save it in a secret store, not the repository or a URL.
- `GITHUB_URL`: optional real HTTPS repository URL; no placeholder is displayed.
- `TRUSTED_CLIENT_IP_HEADER`: empty by default; only `x-real-ip` supported. Set it only when a trusted reverse proxy overwrites that header and prevents clients from reaching the app directly. Do not trust a user-supplied forwarding chain.

Runtime configuration validates at server startup and is read server-side for every operation. Restart/redeploy after changes. Invalid values fail startup. See FEATURE_FLAGS.md for precedence.

## Rate limits and spam

The optional referral-code view preserves email and consent when moving Back. Codes are recorded in the existing referral_source field; this release does not validate referral ownership, grant rewards or send referral emails.

The persistent SQLite limiter uses a global 60 attempts/minute and 500/day budget, plus 3 valid attempts/email/day. If trusted IP extraction is configured, add 5 attempts/IP/hour. These limits count duplicates and honeypot attempts; invalid bodies are rejected before database quota handling. `429` responses carry `Retry-After`. Email/IP limiter keys are HMACs using a random salt persisted in the database. Expired counters are cleaned on subsequent valid attempts.

Without a trusted proxy there is no per-IP application limit. Put connection limits, request rate limits, body-size limits and timeouts at the reverse proxy before public exposure. The app caps JSON at 8 KiB with a five-second read deadline; infrastructure still must handle slow connections and malformed-request floods.

## Admin export and removal

The /admin page provides a browser console for listing signups, CSV export, removal and persistent release switching. Enter ADMIN_EXPORT_TOKEN into the password field; it stays in tab memory only and is cleared by sign-out/reload. No token is embedded in the page. JSON record listing is paginated at25 rows and requires the same bearer authorization as CSV.

Authenticated GET/PATCH /api/admin/settings reads or changes waitlist/public/maintenance mode. PATCH requires the current version; stale saves return409. Changes persist in SQLite and apply on the next server request. Environment maintenance/private-beta pins override stored settings. Environment feature flags remain server-controlled. Admin-selected maintenance can be reversed from settings while export/removal stay paused. Public/public_beta mode shows the public hero when the finder is enabled. Its Open email finder link enters the login-protected tool; independent feature flags and service policies still control access.

Send `Authorization: Bearer <secret>` to `GET /api/admin/waitlist` for CSV. Never place the token in a query string. CSV fields are quoted and formula introducers escaped. Responses disable caching. `DELETE /api/admin/waitlist` with JSON `{ "email": "person@example.com" }` and the same bearer removes a signup; repeated removal is safe. Delete operations require application/json. Maintenance denies both endpoints.

Audit events log operation type and export row count only. Collect those logs securely if a durable administrative audit is needed. One shared token identifies an operator credential, not an individual team member. Rotate it by updating configuration and restarting. Restrict these routes at the proxy.

## Docker

`docker compose up --build -d` builds a non-root standalone server with a named local data volume. Configure the compose environment before launch; default HTTP/blank contact keeps production signup closed. Port 3000 binds to host loopback for a local TLS reverse proxy. Do not expose it directly to the internet. Secrets and local data are excluded from build context.

For Compose variable substitution, copy `.env.example` to root `.env` and configure it there (or export those variables in the shell). Compose does not automatically read Next's `.env.local`. Never commit either file. Do not enable public collection until the operational gates below pass.

The Docker build needs network access to install declared dependencies and fetch build-time Google fonts. No image build or daemon availability should be assumed from the recipe; consult the handoff for actual checks. Pin image digests and review updates in your production release process.

## Backup, retention and removal

Before public launch rehearse this sequence:

1. Pause signup/export/removal (maintenance), then stop every process writing the database.
2. Copy the entire data directory, including any SQLite WAL/SHM sidecars, into access-controlled backup storage. Do not copy only the main database while writers run.
3. Start a disposable instance against a restored copy, verify record counts/admin export and removal without sending any mail, then discard the test copy securely.
4. Restart the real instance in its intended mode. Record backup expiry and deletion requests outside the restore so removed addresses can be reconciled before reopening collection or sending updates.

The 90-day post-launch waitlist retention deadline is an operator procedure, not an automatic scheduler: the app does not know the launch date. Review the list regularly and remove it by that deadline unless separate continued consent exists. Restrict backup retention, document it in the instance notice, and never reintroduce removed addresses from an old backup.

No emails are sent by this code. Review mailbox ownership/consent and mail-provider requirements before sending launch notifications.

## User authentication

The core local MVP consists of the authenticated finder, verifier and domain search. Set FEATURE_DOMAIN_SEARCH=true in public/public-beta mode to enable /domain-search. Production needs the same HTTPS origin and privacy contact as the other contact tools. Domain search is bounded, uses the shared suppression list and never sends mail or automatically probes recipients. See [domain search](DOMAIN_SEARCH.md).

Email verification is available at /email-verifier when FEATURE_EMAIL_VERIFIER is enabled in public/public-beta mode. It uses the existing login system. Syntax, routing and offline domain signals work without paid services. SMTP is disabled by default and additionally requires per-address user opt-in when enabled. Configure an operator-controlled VERIFICATION_SMTP_HELO hostname and VERIFICATION_SMTP_FROM sender, outbound port 25 and the intended VERIFICATION_SMTP_REQUIRE_TLS policy before enabling it. See [verification operations and limits](VERIFICATION.md).

/login and /signup use self-hosted Better Auth email/password authentication. /account requires a valid server-side session and provides signout. When release policy enables discovery, /email-finder also requires a session and POST /api/email-finder returns 401 for unauthenticated callers. Signed-out browser requests return to login with an allowed local destination. Admin access continues to require ADMIN_EXPORT_TOKEN; a user account does not grant operator privileges or beta admission.

Authentication shares the existing WAITLIST_DB_PATH SQLite file. Keep BETTER_AUTH_SECRET stable and private across restarts. Set BETTER_AUTH_URL or APP_ORIGIN to the canonical deployment origin; use HTTPS for production. For local setup, run pnpm setup:local before pnpm dev. This creates missing local credentials and migrates authentication tables without replacing existing records or release settings. It honors development environment-file precedence and preserves nonempty credentials; short credentials fail setup. It never prints credentials. For deployment migrations, use npx auth migrate with the intended deployment environment and database before serving requests. No verification or password-reset emails are configured. Auth pages/API are independent of FEATURE_AUTH and remain reachable in waitlist mode.

Run pnpm test:e2e:auth for isolated signup/login/signout and route-protection browser tests. The test harness migrates a separate database and generates its own ephemeral secret; it does not create users in the application database.

### Account profile and password settings

Signed-in users can edit their name and change their password at /account. Password changes require the current password and sign out other sessions while keeping the current browser signed in. The email address is read-only. These actions use Better Auth built-in endpoints and require no additional migration.

Run pnpm test:account:local with the localhost:3000 instance running to exercise profile persistence and password changes. It creates a unique temporary test account, verifies another test session is revoked and removes only that account and its auth records.
