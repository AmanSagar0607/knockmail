# Accessibility acceptance criteria

Target WCAG 2.2 AA; not a conformance claim. Validate with automated checks plus manual keyboard/screen-reader review before launch.

| Requirement | Pass condition |
| --- | --- |
| Text contrast | Normal text at least 4.5:1; large text at least 3:1 in both themes |
| UI contrast | Required boundaries, icons and focus indicators at least 3:1 against adjacent colors |
| Keyboard | All actions reachable and operable with appropriate native keys; no trap outside intentional modal containment |
| Focus | Visible and not obscured; modal returns focus to invoking control |
| Targets | At least 24 by 24 CSS px or a documented WCAG exception; primary touch actions should be 44 by 44 |
| Labels/errors | Every field has an accessible name; error programmatically associated and exposed without color alone |
| Async updates | Loading and completion exposed to assistive technology; polite announcements do not duplicate or steal focus |
| Reflow | Usable at 320 CSS px without page-level horizontal scroll, except necessary two-dimensional content |
| Resize/zoom | Text at 200% retains content/function; reflow checked at 400% equivalent narrow width |
| Motion | Reduced-motion preference disables nonessential animation |
| Status | Every verification/discovery state has readable text, not only color |
| Tables | Header associations and sort state announced; overflow region keyboard usable |

Test light/dark, invalid input, loading, failure, empty and success at narrow and wide widths. Automated tooling alone must not be treated as a complete accessibility audit.
