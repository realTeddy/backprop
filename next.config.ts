import type { NextConfig } from "next";
import createMDX from "@next/mdx";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  pageExtensions: ["ts", "tsx", "md", "mdx"],
  typedRoutes: true,
  // The lesson help route reads lesson sources to give the AI the step's text.
  outputFileTracingIncludes: {
    "/api/lesson-help": ["./content/lessons/**/*.mdx"],
  },
};

// Plugins are given by name so Turbopack can serialize them.
const withMDX = createMDX({
  options: {
    remarkPlugins: ["remark-gfm", "remark-math"],
    rehypePlugins: [["rehype-katex", { strict: false }]],
  },
});

export default withMDX(nextConfig);
