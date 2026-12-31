# KnockMail shared UI specification

## Context and goals

Design intent: communicate public email discovery with a prominent finder demonstration, a shared editorial grid, warm neutral surfaces, ink typography and one blue action colour.

The latest user critique supersedes the earlier colourful People Search imitation. [DESIGN.md](../../DESIGN.md) records the audit and current decisions. The live [People Search reference](https://clugtm.com/product/people-search) informed product density and Geist, but its pill navigation and pink/mint scene have been removed. KnockMail must retain its own name, artwork, copy and actual capabilities. No reference portraits, review scores or customer counts are used.

The supplied reference inventory lists 164 links, 27 cards, 12 lists, 10 buttons, 10 inputs and 5 navigation groups. These are user-supplied reference observations, not verified KnockMail counts or implementation targets. Teams should prefer the density needed by each actual flow.

## Design tokens and foundations

Runtime authority: `src/app/brand.css`. Portable values: [interface tokens](../../packages/brand/tokens/interface.json). Base UI/Nova and existing Geist loading must remain the component foundation.

| Semantic token | Light | Dark | Rule |
| --- | --- | --- | --- |
| `background` / `foreground` | neutral canvas / near-black | near-black / light neutral | Page content must use this pair. |
| `card` / `card-foreground` | white / near-black | raised dark / light neutral | Search forms and result panels must use this pair. |
| `primary` / `primary-foreground` | deep blue / white | pale blue / near-black | Primary actions must use the matched pair. |
| `muted-foreground` | slate | light slate | Supporting text must still pass normal-text contrast. |
| `border` | light neutral | dark neutral | Decorative separators must not identify a control by themselves. |
| `input`, `ring` | contrasting boundary, blue focus | contrasting boundary, pale-blue focus | Required boundaries and focus must meet 3:1. |
| `background`, `card` | warm neutral canvas and paper | warm dark canvas and paper | Marketing must use the same surface pairs as the application. |
| `destructive` | dark red | pale red | An error must include text and must not depend on colour alone. |

Component guidance must name semantic tokens rather than paste raw colour values. The user-supplied automatic extraction is a reference, not an instruction to pair black backgrounds with low-contrast grey text.

Body type must use Geist, 14.5px with a 1.6 line-height. UI text must use the named 13, 13.5, 14, 14.5, 16 and 20px roles. Technical metadata may use the documented 10–12px roles with normal-text contrast. Marketing headings should use a separate fluid display scale, 40–56px; the extracted UI scale must not flatten the hero hierarchy. Technical identifiers should use the existing mono font sparingly.

New layout rules must use spacing tokens of 4, 8, 12, 16, 24, 32, 48 and 64px. Controls must use the shared 8px radius and panels 12px. Header and section content must align to the same 1200px, twelve-column grid. Ordinary sections must remain unboxed. Decorative shadows, rotated panels and pill navigation must not be used. Motion must use 150 or 200ms tokens; reduced motion must remove decorative transforms/transitions. Existing legacy selectors should migrate when touched, rather than receive arbitrary new values.

## Component-level rules

| Family and anatomy | Variants and states | Interaction, responsive and edge cases |
| --- | --- | --- |
| Navigation: wordmark, product links, account/theme actions | Default text link; hover accent; focus ring; active page underline plus weight; unavailable routes must be omitted. Loading/error/disabled are not applicable to ordinary links. | Tab must reach links; Enter must navigate; pointer and touch must have the same destination. The shared header must wrap without overlap at 320px; navigation labels must remain available. |
| Primary/secondary button: label and optional decorative icon | Default semantic pair; hover darkening; focus ring; active darkening; disabled native state; loading label plus progress; failure must appear in an associated alert. | Enter/Space must activate buttons. Enter in a form must submit once. Primary actions should be at least 44px high. Navigation must remain an anchor, not a button. Loading must prevent duplicate requests and preserve cancellation. |
| Form field: label, control, help, associated error | Default input boundary; hover must preserve contrast; focus ring; active editing; native disabled during work; error text plus `aria-invalid`; loading must retain values. | Labels must remain visible. Text, domain and select controls must support keyboard, pointer and touch. Fields must stack at narrow widths. Long values must remain editable without page overflow. Browser validation and server validation must both remain available. |
| Search preferences: labelled group, opt-in controls, disclosure | Default unchecked optional sources; fast mode retains its existing checked default; hover/focus must expose the same controls; checked state must include its native mark; disabled during search; errors must remain outside and associated with the request. | Space must toggle a focused checkbox. Provider labels and costs/limits must remain visible before opt-in. Preferences must follow the primary action visually without changing submitted values. Touch labels must activate the checkbox. |
| Search/result panels: heading, query, outcome, source details | Unsubmitted, loading, found, no-match, partial, canceled and request-failure must remain distinct. Static result text has no hover/active/disabled state. Copy/verify controls must follow button state rules. | Long names, addresses and source URLs must wrap. An empty result must not imply an address does not exist. A time-budget stop must explain how to request more coverage. Input must survive failures. Completion must use a polite status without moving focus unexpectedly. |
| Evidence card: discovery label, address, independent checks, source URL, excerpt and time | Published, snippet-only and mailbox status must remain separate. Copy success/failure must be announced. Provider failure must remain visible alongside other completed sources. | Links must open safely with descriptive context and visible wrapping. Source details must be operable with Enter/Space on the native disclosure. Optional service queries must retain explicit consent. |
| FAQ: question summary and answer | Closed/open; hover/focus visible; native active state. Disabled/loading/error are not applicable. | Native details/summary must support Enter/Space, pointer and touch. Answers must be readable without hover or animation. |
| Catalogue: tabs, character/state selects, icon search and downloads | Selected tab must be indicated by more than colour. Search must have an explicit empty state. Component demonstrations must disclose that they do not search or send data. | Base UI tab arrow-key navigation must remain intact. Selects must work natively. Downloads must name the asset. Icons must remain legible at 16/20/24px and use `currentColor`. |
| Marketing preview and companions | Preview must be explicitly labelled as an example and use fictional example.org data. Decorative artwork has no disabled/error/loading interaction; real product loading/error companions must be paired with text. | Artwork must not block text or controls. On mobile, preview details must stack; Pip remains attached to its explanation. No hover-only information or automatic sound is permitted. |

## Accessibility requirements and acceptance criteria

Target: WCAG 2.2 AA. This specification is not a conformance claim.

| Check | Pass/fail acceptance |
| --- | --- |
| Contrast | Normal text must reach 4.5:1; large text and required UI boundaries/focus must reach 3:1 against adjacent surfaces in both themes. Automated token measurements must be recorded. |
| Keyboard | All interactive elements must be reachable and operable using their native keys; focus must remain visible and unobscured. No unintended trap may occur. |
| Touch | Targets must meet 24px minimum or an applicable documented exception; primary mobile actions should reach 44px. |
| Reflow | At 320 CSS px there must be no page-level horizontal scroll or lost controls. Necessary two-dimensional tables must use a labelled local scroll region. |
| Labels/errors | Each field must have an accessible name. Errors must be programmatically associated and exposed without colour alone. |
| Async status | Loading/completion must be announced; duplicate submits must be blocked; cancellation must remain available when supported. |
| Motion | Reduced-motion preference must suppress decorative transforms and transitions. No essential meaning may depend on animation. |
| Evidence | Published, inferred and mailbox checked must never be interchangeable labels. Source URLs and observation dates must remain available. |

Formal screen-reader and physical-device review remain pending. Teams must not claim full accessibility conformance from token and Chromium checks alone.

## Content and tone standards

Copy must be concise, factual and describe the next action. Use “Find email”, “Confirm company”, “Mailbox not checked”, and “No match in the pages checked.” Partial results must name the coverage limit and give a practical next step. “Turn off fast mode and run again to check more company content” is preferred to “Try harder”.

Marketing must not promise universal employee access, guaranteed delivery, unlimited free providers or operational agent access. The public API/MCP connection remains planned. Sample contacts must be visibly fictional. Provider query retention and paid/free allowances must remain explicit.

## Anti-patterns and migration notes

- Components must not copy the reference's portraits, logos, claims, customer lists or exact copy.
- Implementations must not use extracted colour values without checking the actual foreground/background pairing.
- Components must not hide focus, truncate the only evidence link, place required explanations solely in tooltips, or use colour as the only status indicator.
- Designers must not add decorative search controls that appear functional. The hero preview must remain labelled illustrative.
- Service matching, consent, quotas, authentication, retention and release controls must not change during visual migration.
- Unused paper/WebGL homepage components and their obsolete CSS have been removed. Tests for active navigation must check actual links and icons rather than obsolete canvas decorations.

## QA checklist

- [ ] Both themes must pass contrast checks for normal text, primary actions, input boundaries and focus.
- [ ] Homepage, finder and catalogue must reflow at 320/390/768/1440px where applicable.
- [ ] Keyboard navigation, native FAQ, form labels and catalogue interactions must pass.
- [ ] Existing finder/domain/verifier/auth regression checks must pass after visual changes.
- [ ] Empty, error, loading, partial and found results must remain distinguishable.
- [ ] No source evidence, timestamps or privacy choices may disappear.
- [ ] Production build, lint, types and local documentation links must pass.
- [ ] Final screenshots and remaining limitations must be recorded in [validation](BRAND_VALIDATION.md).

Checkboxes above are acceptance requirements, not a claim that every audit has been completed. See the validation record for observed outcomes.
