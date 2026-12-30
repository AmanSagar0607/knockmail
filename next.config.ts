import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@crawlee/core"],
  distDir: process.env.KNOCKMAIL_DOMAIN_SEARCH_E2E === "true" ? ".next-domain-search-e2e" : process.env.KNOCKMAIL_VERIFICATION_E2E === "true" ? ".next-verification-e2e" : process.env.KNOCKMAIL_DISCOVERY_E2E === "true" ? ".next-discovery-e2e" : process.env.KNOCKMAIL_AUTH_E2E === "true" ? ".next-auth-e2e" : process.env.KNOCKMAIL_E2E === "true" ? ".next-e2e" : ".next",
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
