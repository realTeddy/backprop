import type { MDXContent } from "mdx/types";

/** Lesson id → MDX module. Keep in sync with LESSONS in registry.ts. */
const CONTENT: Record<string, () => Promise<{ default: MDXContent }>> = {
  "chain-rule/welcome-back": () => import("@/content/lessons/chain-rule/01-welcome-back.mdx"),
  "chain-rule/activations": () => import("@/content/lessons/chain-rule/02-activations.mdx"),
  "chain-rule/branching-paths": () => import("@/content/lessons/chain-rule/03-branching-paths.mdx"),
  "chain-rule/fan-out": () => import("@/content/lessons/chain-rule/04-fan-out.mdx"),
  "chain-rule/backprop-graph": () => import("@/content/lessons/chain-rule/05-backprop-graph.mdx"),
};

/** Source file for a lesson (the help route reads it for step context). */
export const LESSON_SOURCE: Record<string, string> = {
  "chain-rule/welcome-back": "content/lessons/chain-rule/01-welcome-back.mdx",
  "chain-rule/activations": "content/lessons/chain-rule/02-activations.mdx",
  "chain-rule/branching-paths": "content/lessons/chain-rule/03-branching-paths.mdx",
  "chain-rule/fan-out": "content/lessons/chain-rule/04-fan-out.mdx",
  "chain-rule/backprop-graph": "content/lessons/chain-rule/05-backprop-graph.mdx",
};

export async function loadLessonContent(id: string): Promise<MDXContent | null> {
  const load = CONTENT[id];
  if (!load) return null;
  return (await load()).default;
}
