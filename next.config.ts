import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // AGENTS.md is written by hand for this repo; Next.js should not add its own blocks to it.
  agentRules: false,
  experimental: { agentUpgrade: false },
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
