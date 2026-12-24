# KnockMail

A proposed free, open-source, self-hostable professional email finder, starting with job seekers.

**Current status: research and planning.** The app still displays the Next.js starter. Waitlist, database, discovery, authentication, release enforcement and MCP are not implemented. Documentation describes proposed behavior unless explicitly marked observed.

Start with [product vision](docs/PRODUCT_VISION.md), [requirements](docs/PRD.md), [roadmap](docs/ROADMAP.md) and [architecture](docs/ARCHITECTURE.md).

**Coding agents:** read [AGENTS.md](AGENTS.md), [handoff](docs/agents/HANDOFF.md) and [context.json](docs/agents/context.json). For optional product integration see [AI and MCP design](docs/AI_MCP.md). There is no connectable KnockMail MCP server yet.

Use pnpm 12.30.1 as declared in package.json: `pnpm dev`, `pnpm lint`, `pnpm exec tsc --noEmit`. Test packages exist, but no project test scripts/suites were found. The proposed `.env.example` is not consumed by runtime code yet. The project license remains undecided.

The original scaffold instructions below remain applicable for local startup.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
