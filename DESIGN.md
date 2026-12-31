# KnockMail design audit and implementation decisions

## Context and goals

The current user feedback supersedes the colourful People Search composition. The direction is restrained, warm editorial product design: one grid, one action colour, a prominent finder demonstration and existing character artwork used with purpose. This is the current design authority alongside [brand specification](docs/design/BRAND.md).

## Audit before consolidation

| Finding | Evidence in the existing implementation | Decision |
| --- | --- | --- |
| Disconnected composition | Header used a 1200px pill while the pink/mint hero used a 1400px scene and rotated ground plane. | Use one 1200px content container, a 12-column grid and a flat header aligned with the hero. |
| Accumulated CSS | `brand.css` contained the warm pass plus appended People Search overrides, repeated button/hero/media selectors and unused postage/orbit/slip rules. | Replace that sheet with a single organised token-driven implementation. Remove unused decorative rules. |
| Product preview too secondary | Large hero copy and scene separated the finder example from the introduction. | Place an enlarged finder example alongside the product headline; stack naturally on mobile. |
| Unclear heading hierarchy | Clever taglines competed with 52px tool headings, separate type sizes and inconsistent emphasis. | Use a shared display/section/page/component hierarchy; name email discovery immediately. |
| Unnecessary surface treatments | Rotated evidence card, pill header, scene and heterogeneous card radii. | Use straight alignment, one control radius and one panel radius; borders rather than decorative shadows. |
| Mascot overuse | Multiple floating hero characters, repeated decorative characters and large login artwork. | Pip explains the finder; Dot confirms company identity; Loop covers evidence; Rue explains checks; Flo saved work; Milo introductions. Use consistent size families. |
| Incomplete narrative | Source warnings repeated while capabilities/open-source/privacy and footer navigation lacked a clear sequence. | Follow introduction/demo, trust, process, capabilities, evidence, principles, family, FAQ, closing and footer. |
| Shared surfaces | Tools, authentication, account, saved data, privacy, admin and release fallback use the same header/footer and semantic primitives, but legacy CSS gave some forms yellow hover actions and different headings. | Apply shared semantic colour/type/control rules to all surfaces; preserve route/auth/release behavior. |
| Existing accessibility base | Base UI/Nova, native controls, explicit source status and reduced motion already exist. | Preserve these; test reflow, focus, status, failure, keyboard navigation and measured contrast. |

## Unified design language

- Content must use the shared 1200px maximum container with 32px desktop and 18px mobile gutters. Marketing sections must use the same twelve-column grid and 24px column gap; mobile must stack without changing reading order.
- Surfaces must be warm neutral and ink; blue must identify primary interactions. Character colours must remain limited to the artwork and documented identity palette.
- Layout must use 4/8/12/16/24/32/48/64px spacing tokens. Major sections must use 64px vertical rhythm, reducing to 48px on mobile.
- Display headings must use the 40–56px fluid scale; section headings 28–36px; page headings 28–40px; component headings 16–20px. Body must remain Geist 14.5px with readable line height. Text must not be tightly tracked at small sizes.
- Controls must use the shared 8px radius and panels 12px. Ordinary content must not be boxed without a functional grouping purpose. No gradients, glass effects, rotated panels or arbitrary decorative shadows.
- The finder demonstration must say “Example” and use fictional `example.org` data. It must not imply a live search, verified mailbox or autonomous activity.
- Primary, hover, focus-visible, active, disabled, loading, error and success behavior must follow the shared component state specification in [UI guidance](docs/design/PEOPLE_SEARCH_UI.md). That document's reference palette/composition is superseded by this audit and the current runtime tokens.

## Scope and safeguards

The audit covers every app page and its shared layout: home; finder, verifier and domain search; login/signup; account; saved data; privacy; brand studio; administration; waitlist alias and release/maintenance fallback; not-found recovery. Changes are visual and content only. Authentication, release gates, source matching, retention, opt-in choices and quotas must remain unchanged.

Legacy illustrations used by release/recovery pages may remain where removing them would expand the task. Unmounted legacy homepage artwork is not part of the active design. Unrelated accessible primitives must not be deleted merely because the new homepage does not use them.

## Assets and responsibilities

Original source assets live in [brand package](packages/brand/README.md); the [character manifest](packages/brand/manifest.json) defines the six existing names. [KnockIcons](packages/icons/README.md) supplies consistent current-colour symbols. Characters must stay decorative when equivalent status text exists; expression must never substitute for a real status. No sound is used.

## Before and after / validation

Screenshots and observed test outcomes are recorded in [brand validation](docs/design/BRAND_VALIDATION.md). Before screenshots represent the rejected colourful composition; after screenshots represent this consolidated system. Remaining limits include physical devices, formal screen-reader review and final human art approval. No full accessibility-conformance or universal email-coverage claim is made.
