# Token specification

Current source: src/app/globals.css. Phase 00 fixed the Geist mapping and added explicit focus/reduced-motion styles. Recommendations below remain specifications, not a complete accessibility-audit claim. The earlier self-reference finding below has been resolved.

| Purpose | Existing semantic pair / proposed use |
| --- | --- |
| Page | background / foreground |
| Elevated content | card / card-foreground |
| Primary action | primary / primary-foreground |
| Supporting text | muted / muted-foreground |
| Boundaries/focus | border, input, ring |
| Failure | destructive plus explicit text/icon |

Every color must use semantic tokens, including future evidence/status colors with theme-specific foreground/background pairs. Do not reuse chart colors as proof of status. Both themes must pass measured contrast checks before shipping. Do not copy the supplied Hunter black base or orange brand color.

Use Geist sans for content and mono sparingly for technical identifiers. Resolve the observed self-referential font-sans mapping before relying on it. Proposed type scale: 12, 14, 16, 20, 24, 32 and 40 CSS pixels; body 16/24. Supporting 12px text must remain readable and meet normal-text contrast.

Proposed spacing scale in pixels: 4, 8, 12, 16, 24, 32, 48, 64. Use existing radius tokens; keep the existing 0.625rem base unless a reviewed design changes it. No component-specific arbitrary radii. Default shadows should be absent; overlays may use a restrained shared elevation token.

Motion should use shared 100/150/200ms durations and avoid decorative transforms. Focus styling must meet ACCESSIBILITY.md, even if current ring opacity needs adjustment. Proposed layouts: 1120px maximum content width, 24px desktop gutters and 16px mobile gutters; single-column forms below 640px.
