import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Agent guidance lives in docs/AGENTS.md; don't generate a root AGENTS.md on `next dev`.
  agentRules: false,
  cacheComponents: true,
  partialPrefetching: true,
  // Resume PDFs read their fonts from disk at runtime (src/modules/resumes/pdf/server.ts),
  // which file tracing can't see: include them in the PDF route and in the editor page,
  // where the ATS check's server action renders the PDF. Keys are route globs, so the
  // brackets are escaped. @react-pdf/renderer is already on Next's built-in list of
  // server external packages, so it needs no serverExternalPackages entry.
  outputFileTracingIncludes: {
    "/resumes/\\[id\\]/pdf": ["./public/resume-fonts/**/*"],
    "/resumes/\\[id\\]": ["./public/resume-fonts/**/*"],
  },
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
