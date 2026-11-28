import type { MDXComponents } from "mdx/types";

// Lesson MDX files get their interactive components from the lesson registry
// (see lib/lessons/mdx-components.tsx); this file only satisfies @next/mdx.
export function useMDXComponents(components: MDXComponents): MDXComponents {
  return components;
}
