import type { MDXComponents } from "mdx/types";
import {
  Blank,
  Callout,
  Choice,
  Exercise,
  Hint,
  Lesson,
  Option,
  Solution,
  Step,
} from "@/components/lessons/runtime";
import { CompGraph } from "@/components/lessons/comp-graph";
import { ActivationPlot, NudgeLab } from "@/components/lessons/plots";
import { PathOnSurface } from "@/components/lessons/path-on-surface";

/** Everything lesson MDX can use without importing. */
export const lessonComponents: MDXComponents = {
  Lesson,
  Step,
  Exercise,
  Blank,
  Choice,
  Option,
  Hint,
  Solution,
  Callout,
  CompGraph,
  ActivationPlot,
  NudgeLab,
  PathOnSurface,
};
