# Phase 00: waitlist

Implemented application milestone; public deployment still needs operational launch gates. See PRD/FEATURE_FLAGS for requirements and OPERATIONS for setup. Storage is Node SQLite on one persistent host; admin operations use an operator bearer secret. Docker recipes require validation against a running engine.

Deliver a clear homepage, persistent signup, atomic duplicate prevention, shared abuse limits, privacy notice/consent where needed, optional referral source and authenticated admin export. No paid provider is required. No finder/API/MCP operation may be publicly accessible in waitlist mode.

Exit criteria: data survives restart and backup/restore; concurrent duplicate test passes; storage/rate-limit errors are accessible; export denies non-admins; direct unreleased routes fail; keyboard/mobile checks pass; privacy contact and retention decisions are published.
