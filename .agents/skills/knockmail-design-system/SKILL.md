---
name: knockmail-design-system
description: Apply KnockMail-specific Base UI/Nova design rules when specifying or editing KnockMail forms, evidence results, verification statuses, page layouts or design documentation.
---

# KnockMail design work

Resolve documentation paths from the repository root. Read AGENTS.md and docs/agents/HANDOFF.md for current authorization and implementation status.

For visual foundations read docs/design/DESIGN_SYSTEM.md and TOKENS.md. For controls/results read COMPONENTS.md; for page flows read PAGE_SPECIFICATIONS.md. Read ACCESSIBILITY.md for acceptance criteria and CONTENT_GUIDELINES.md for user-facing copy.

Reuse src/components/ui Base UI/Nova primitives. Preserve semantic tokens and current Geist foundation unless the task authorizes a change. Inspect globals.css rather than copying Hunter colors or the supplied unverified TypeUI extraction.

Keep publicly found/inferred discovery separate from mailbox validity. Show evidence URLs, checked time and limitations. Never present guessed contacts, fake counts or inferred addresses as verified.

Specify applicable default, hover, focus-visible, active, disabled, loading, error and success states. Check keyboard, narrow layouts, long content, both themes and reduced motion. Report actual checks separately from proposed criteria. Do not describe an unaudited UI as WCAG-conformant.
