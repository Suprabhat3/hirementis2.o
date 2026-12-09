import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Agent guidance lives in docs/AGENTS.md; don't generate a root AGENTS.md on `next dev`.
  agentRules: false,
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
