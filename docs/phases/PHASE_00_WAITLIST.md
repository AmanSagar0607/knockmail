# Phase 00: waitlist

Proposed first public release. See PRD and FEATURE_FLAGS for canonical requirements.

Deliver a clear homepage, persistent signup, atomic duplicate prevention, shared abuse limits, privacy notice/consent where needed, optional referral source and authenticated admin export. No paid provider is required. No finder/API/MCP operation may be publicly accessible in waitlist mode.

Exit criteria: data survives restart and backup/restore; concurrent duplicate test passes; storage/rate-limit errors are accessible; export denies non-admins; direct unreleased routes fail; keyboard/mobile checks pass; privacy contact and retention decisions are published.
