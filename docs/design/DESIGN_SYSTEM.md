# KnockMail design system

Status: proposed guidance over the existing Base UI/Nova foundation. No visual redesign or compliance audit was performed.

KnockMail must have an original, minimal, search-focused identity with explicit evidence and understandable uncertainty. Preserve existing primitives; do not clone Hunter branding or duplicate shadcn components. Keep the current Geist foundation initially; the pasted Inter extraction is not evidence for changing it.

Use [tokens](TOKENS.md), [component behavior](COMPONENTS.md), [accessibility criteria](ACCESSIBILITY.md), [content](CONTENT_GUIDELINES.md) and [page specifications](PAGE_SPECIFICATIONS.md). Interactive designs must document all applicable states and responsive handling. Non-applicable states must be identified rather than invented.

No decorative gradients, glassmorphism, excessive shadows/nested cards, meaningless badges, fake metrics or invented testimonials. Prefer restrained borders and clear typography. Motion should explain state changes and must respect reduced-motion preferences.

QA before UI approval: verify Nova reuse, semantic colors, both themes, all form states, keyboard operation, contrast, narrow reflow, long email/source content and evidence labels. Existing CSS values are a starting point, not proof of compliance.
