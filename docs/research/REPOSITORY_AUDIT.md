# Repository audit

This is the baseline inspection before Phase 00 implementation. Current capabilities and checks are recorded in docs/agents/HANDOFF.md and context.json; starter-only findings below are historical.

Reviewed 2026-12-24. Inspected root instructions, package.json, lock/workspace inventory, components.json, TypeScript/ESLint/Next configuration, git status, app files, CSS tokens, component inventory and representative primitives/utilities. This was not a line-by-line audit of every generated component.

Observed: Next.js 16.5.3/React 19.3.1 starter; pnpm declared; Base UI/Nova foundation; no application backend, storage or discovery. Existing modified package/lock/workspace/CSS and untracked component/helper files predated this review. They were preserved.

Read installed Next guides at `node_modules/next/dist/docs/app/guides/environment-variables.md`, `app/getting-started/route-handlers.md` and `app/api-reference/file-conventions/route.md`. This installation uses `docs/app/`, not the older numbered documentation tree. Current `next.config.ts` enables cacheComponents; its installed guide warns that the route `dynamic` export is unsupported with that setting. Recheck the relevant local guide before implementation.

`npm run lint` failed with two existing errors: carousel.tsx:98 and use-mobile.ts:14, both react-hooks/set-state-in-effect. No global suppression was added. No build or browser tests were run. Preserve this as a baseline, not proof the app is production-ready.

Reuse components, tokens, validators and installed test libraries. Root metadata/page are placeholders. CSS has `--font-sans: var(--font-sans)` while the layout supplies `--font-geist-sans`; review the self-reference before UI implementation. Dark tokens do not prove a working theme toggle.

Research skills were inspected for reusable agent instructions. The system skill-creator guidance informed the concise design skill. No new runtime packages or services were installed.
