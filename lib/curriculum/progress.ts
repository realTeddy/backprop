import type { Curriculum, Topic } from "./graph";
import { isUnlocked, MASTERY_UNLOCK_THRESHOLD } from "./prerequisites";
import { topicWithAncestors } from "./topic-id";

export type TopicStatus = "mastered" | "in-progress" | "ready" | "locked";

export function topicStatus(
  topic: Topic,
  mastery: Map<string, number>,
): TopicStatus {
  const score = mastery.get(topic.id) ?? 0;
  if (score >= MASTERY_UNLOCK_THRESHOLD) return "mastered";
  if (!isUnlocked(topic, mastery)) return "locked";
  return score > 0 ? "in-progress" : "ready";
}

export function missingPrerequisites(
  topic: Topic,
  mastery: Map<string, number>,
): string[] {
  return topic.prerequisites.filter(
    (p) => (mastery.get(p) ?? 0) < MASTERY_UNLOCK_THRESHOLD,
  );
}

/**
 * Ordered recommendations for what to study next.
 *  1. Topics that `justCompleted` directly unlocks (keeps momentum on a path)
 *  2. In-progress topics, closest to mastery first
 *  3. Ready-to-start topics in curriculum order
 * Optional topics are only suggested when nothing required is available.
 */
export function recommendNextTopics(
  curriculum: Curriculum,
  mastery: Map<string, number>,
  opts: { justCompleted?: string | null; limit?: number } = {},
): Topic[] {
  const { justCompleted = null, limit = 3 } = opts;
  const candidates = curriculum.topics.filter((t) => {
    const s = topicStatus(t, mastery);
    return (s === "in-progress" || s === "ready") && t.id !== justCompleted;
  });

  const order = new Map(curriculum.topics.map((t, i) => [t.id, i]));
  const rank = (t: Topic) => {
    const unlockedByLast =
      justCompleted && t.prerequisites.includes(justCompleted) ? 0 : 1;
    const optional = t.optional ? 1 : 0;
    const inProgress = (mastery.get(t.id) ?? 0) > 0 ? 0 : 1;
    return [optional, unlockedByLast, inProgress];
  };

  candidates.sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < ra.length; i++) {
      if (ra[i] !== rb[i]) return ra[i]! - rb[i]!;
    }
    const sa = mastery.get(a.id) ?? 0;
    const sb = mastery.get(b.id) ?? 0;
    if (sa !== sb) return sb - sa;
    return order.get(a.id)! - order.get(b.id)!;
  });

  return candidates.slice(0, limit);
}

export type JourneyProgress = {
  mastered: number;
  total: number;
  /** 0-100, giving partial credit for in-progress topics. */
  percent: number;
};

/** Progress across all required (non-optional) topics toward the final GPT. */
export function journeyProgress(
  curriculum: Curriculum,
  mastery: Map<string, number>,
): JourneyProgress {
  const required = curriculum.topics.filter((t) => !t.optional);
  let credit = 0;
  let mastered = 0;
  for (const t of required) {
    const s = Math.min(mastery.get(t.id) ?? 0, MASTERY_UNLOCK_THRESHOLD);
    credit += s / MASTERY_UNLOCK_THRESHOLD;
    if (s >= MASTERY_UNLOCK_THRESHOLD) mastered++;
  }
  return {
    mastered,
    total: required.length,
    percent: required.length ? Math.round((credit / required.length) * 100) : 0,
  };
}

export type Milestone = {
  topic: Topic;
  /** Topics (incl. the milestone itself) needed to finish it. */
  required: number;
  done: number;
  reached: boolean;
};

/**
 * Project topics on the main path, each with how much of its prerequisite
 * subtree is mastered. These are the "boss levels" of the curriculum.
 */
export function milestones(
  curriculum: Curriculum,
  mastery: Map<string, number>,
): Milestone[] {
  return curriculum.topics
    .filter((t) => t.project && !t.optional)
    .map((topic) => {
      const ids = topicWithAncestors(topic.id, curriculum);
      let done = 0;
      for (const id of ids) {
        if ((mastery.get(id) ?? 0) >= MASTERY_UNLOCK_THRESHOLD) done++;
      }
      return {
        topic,
        required: ids.size,
        done,
        reached: (mastery.get(topic.id) ?? 0) >= MASTERY_UNLOCK_THRESHOLD,
      };
    });
}

export type PracticeRow = {
  topicId: string;
  score: number;
  lastPracticedAt: string | null;
};

/**
 * Mastered topics that haven't been touched in `afterDays` days, stalest
 * first. A short review keeps them from fading.
 */
export function reviewDue(
  curriculum: Curriculum,
  rows: PracticeRow[],
  now: Date,
  afterDays = 21,
): Array<{ topic: Topic; daysSince: number }> {
  const out: Array<{ topic: Topic; daysSince: number }> = [];
  for (const r of rows) {
    const topic = curriculum.byId.get(r.topicId);
    if (!topic || r.score < MASTERY_UNLOCK_THRESHOLD || !r.lastPracticedAt) continue;
    const daysSince = Math.floor(
      (now.getTime() - new Date(r.lastPracticedAt).getTime()) / 86_400_000,
    );
    if (daysSince >= afterDays) out.push({ topic, daysSince });
  }
  return out.sort((a, b) => b.daysSince - a.daysSince);
}
