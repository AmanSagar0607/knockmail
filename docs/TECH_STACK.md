# Technical stack

Observed in package.json on 2026-12-24: Next.js 16.5.3, React 19.3.1, TypeScript 5 range, Tailwind 4.3.3, Base UI, shadcn base-nova, TanStack Query/Table, React Hook Form, Zod, Motion, next-themes, Vitest and Playwright. pnpm 12.30.1 is declared. Installed test packages do not mean tests run.

Reuse existing components and validators. The layout loads Geist, not Inter. Light/dark tokens exist, but no root theme provider/switch was observed. Libraries being installed does not establish active product integrations.

Use TypeScript services first. Compare a small HTTP parser with Crawlee after measuring needs. Reacher is an optional Rust verifier candidate; SearXNG is an optional independently operated search source. No dependencies were installed in this review.

Phase 00 uses Node's built-in DatabaseSync API with SQLite for a single persistent host; no database package was added. Node 24.4+ is required. Initial tables are created idempotently. Hosted multi-instance storage and migration framework remain future decisions. The open-source commitment does not substitute for a LICENSE file.
