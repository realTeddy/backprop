/**
 * Authored lessons. Metadata lives here (safe for client and server); the
 * MDX bodies are mapped in lib/lessons/content.ts.
 *
 * A lesson id is `${topicId}/${slug}`. Lessons in a topic are listed in
 * teaching order. To add one: write content/lessons/<topic>/<nn>-<slug>.mdx,
 * add its metadata here and its import in content.ts.
 */

export type LessonMeta = {
  id: string;
  topicId: string;
  slug: string;
  title: string;
  /** One line shown on the unit page. */
  summary: string;
  minutes: number;
};

const lesson = (topicId: string, slug: string, title: string, summary: string, minutes: number): LessonMeta => ({
  id: `${topicId}/${slug}`,
  topicId,
  slug,
  title,
  summary,
  minutes,
});

export const LESSONS: LessonMeta[] = [
  lesson(
    "chain-rule",
    "welcome-back",
    "Welcome back: a neuron is a chain",
    "Recap where you left off, feel what a derivative measures, and warm up on the neuron you already know.",
    12,
  ),
  lesson(
    "chain-rule",
    "activations",
    "One more link: activation functions",
    "Put ReLU and sigmoid into the chain, see their slopes, and find out when a gradient dies.",
    15,
  ),
  lesson(
    "chain-rule",
    "branching-paths",
    "When paths branch: the multivariable chain rule",
    "A value that depends on two moving inputs. Watch the two contributions add up.",
    15,
  ),
  lesson(
    "chain-rule",
    "fan-out",
    "Fan-out: gradients add up",
    "When one variable feeds several places, its gradient is the sum over every path.",
    12,
  ),
  lesson(
    "chain-rule",
    "backprop-graph",
    "Checkpoint: backprop through a whole neuron",
    "Run forward and backward through a two-input sigmoid neuron by hand. Finishing this completes the topic.",
    15,
  ),
];

export function lessonsForTopic(topicId: string): LessonMeta[] {
  return LESSONS.filter((l) => l.topicId === topicId);
}

export function getLesson(topicId: string, slug: string): LessonMeta | undefined {
  return LESSONS.find((l) => l.topicId === topicId && l.slug === slug);
}

export function getLessonById(id: string): LessonMeta | undefined {
  return LESSONS.find((l) => l.id === id);
}

export function topicHasLessons(topicId: string): boolean {
  return LESSONS.some((l) => l.topicId === topicId);
}

/** The lesson after `id` within the same topic, if any. */
export function nextLesson(id: string): LessonMeta | undefined {
  const l = getLessonById(id);
  if (!l) return undefined;
  const list = lessonsForTopic(l.topicId);
  return list[list.indexOf(l) + 1];
}
