import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.KNOCKMAIL_E2E === "true" ? ".next-e2e" : ".next",
  output: process.env.KNOCKMAIL_STANDALONE === "true" ? "standalone" : undefined,
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
