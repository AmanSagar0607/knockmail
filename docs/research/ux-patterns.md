# UX patterns

Proposed KnockMail requirements derived from the [product investigation](HUNTER_ANALYSIS.md), not an authenticated competitor UI audit.

Use one primary task per screen. Keep form labels visible, distinguish unresolved company identity from no email found, and preserve input after failures. Results must show source links, timestamps and plain-language uncertainty next to the address. Do not bury inferred status in a tooltip.

No-result copy should say “No public email address found.” A timed-out check should say which step could not finish and permit a bounded retry. Never convert operational failure into a false negative.

On mobile stack form fields and keep result actions keyboard accessible. Announce asynchronous completion politely without moving focus away from the user's current task. See [accessibility](../design/ACCESSIBILITY.md).
