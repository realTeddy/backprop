import { MASTERY_UNLOCK_THRESHOLD } from "@/lib/curriculum/prerequisites";

export type ScoringEvent = {
  exercise_id: string | null;
  kind: string;
  correct: boolean | null;
};

/**
 * Credit for one exercise, from its event log:
 *   right first try, no hint → 1
 *   solved after retries     → 0.75 (0.6 if a hint was shown)
 *   solution revealed        → 0.3
 *   never solved             → 0
 */
export function exerciseCredit(events: ScoringEvent[]): number {
  const answers = events.filter((e) => e.kind === "answer");
  const firstCorrect = answers.findIndex((e) => e.correct);
  const revealedAt = events.findIndex((e) => e.kind === "reveal");
  const solvedAt = events.findIndex((e) => e.kind === "answer" && e.correct);
  if (revealedAt !== -1 && (solvedAt === -1 || revealedAt < solvedAt)) return 0.3;
  if (firstCorrect === -1) return 0;
  if (firstCorrect === 0) return 1;
  return events.some((e) => e.kind === "hint") ? 0.6 : 0.75;
}

/** 0-100 for a lesson; 100 when it has no exercises. */
export function lessonScore(events: ScoringEvent[]): number {
  const byExercise = new Map<string, ScoringEvent[]>();
  for (const e of events) {
    if (!e.exercise_id) continue;
    if (!byExercise.has(e.exercise_id)) byExercise.set(e.exercise_id, []);
    byExercise.get(e.exercise_id)!.push(e);
  }
  if (byExercise.size === 0) return 100;
  let total = 0;
  for (const evs of byExercise.values()) total += exerciseCredit(evs);
  return Math.round((total / byExercise.size) * 100);
}

/**
 * Topic mastery from its lessons. Unfinished lessons count as 0, and the
 * score stays below the unlock threshold until every lesson is done. It
 * never drops below a score earned earlier (e.g. from the chat tutor).
 */
export function topicScoreFromLessons(
  lessonIds: string[],
  completedScores: Map<string, number>,
  previous: number,
): number {
  if (lessonIds.length === 0) return previous;
  const sum = lessonIds.reduce((s, id) => s + (completedScores.get(id) ?? 0), 0);
  let score = Math.round(sum / lessonIds.length);
  const allDone = lessonIds.every((id) => completedScores.has(id));
  if (!allDone) score = Math.min(score, MASTERY_UNLOCK_THRESHOLD - 1);
  return Math.max(previous, score);
}
