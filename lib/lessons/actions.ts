"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getLessonById, lessonsForTopic } from "@/lib/lessons/registry";
import { lessonScore, topicScoreFromLessons } from "@/lib/lessons/scoring";

const EventSchema = z.object({
  lessonId: z.string(),
  step: z.number().int().min(0).nullable(),
  exerciseId: z.string().max(120).nullable(),
  kind: z.enum(["answer", "hint", "reveal", "step", "help"]),
  correct: z.boolean().nullable(),
  payload: z.record(z.string(), z.unknown()).default({}),
});
export type LessonEventInput = z.input<typeof EventSchema>;

async function authed() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Append one activity event. Fire-and-forget from the client. */
export async function logLessonEvent(input: LessonEventInput): Promise<void> {
  const e = EventSchema.parse(input);
  const lesson = getLessonById(e.lessonId);
  if (!lesson) return;
  const { supabase, user } = await authed();
  if (!user) return;

  await supabase.from("lesson_events").insert({
    user_id: user.id,
    lesson_id: lesson.id,
    topic_id: lesson.topicId,
    step: e.step,
    exercise_id: e.exerciseId,
    kind: e.kind,
    correct: e.correct,
    payload: e.payload,
  });

  if (e.kind === "step" && e.step !== null) {
    await supabase.from("lesson_progress").upsert(
      {
        user_id: user.id,
        lesson_id: lesson.id,
        topic_id: lesson.topicId,
        current_step: e.step,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,lesson_id" },
    );
  }
}

/** Mark the lesson started (idempotent) so the unit page shows it in progress. */
export async function startLesson(lessonId: string): Promise<void> {
  const lesson = getLessonById(lessonId);
  if (!lesson) return;
  const { supabase, user } = await authed();
  if (!user) return;
  await supabase.from("lesson_progress").upsert(
    { user_id: user.id, lesson_id: lesson.id, topic_id: lesson.topicId },
    { onConflict: "user_id,lesson_id", ignoreDuplicates: true },
  );
}

export type CompleteLessonResult = {
  score: number;
  topicScore: number;
  topicComplete: boolean;
};

/** Score the lesson from its events, then roll the topic's mastery forward. */
export async function completeLesson(lessonId: string): Promise<CompleteLessonResult | null> {
  const lesson = getLessonById(lessonId);
  if (!lesson) return null;
  const { supabase, user } = await authed();
  if (!user) return null;

  const { data: events } = await supabase
    .from("lesson_events")
    .select("exercise_id, kind, correct")
    .eq("user_id", user.id)
    .eq("lesson_id", lesson.id)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  const score = lessonScore(events ?? []);
  const now = new Date().toISOString();

  // Keep the best score if the lesson is redone.
  const { data: existing } = await supabase
    .from("lesson_progress")
    .select("score")
    .eq("user_id", user.id)
    .eq("lesson_id", lesson.id)
    .maybeSingle();
  const best = Math.max(score, existing?.score ?? 0);

  await supabase.from("lesson_progress").upsert(
    {
      user_id: user.id,
      lesson_id: lesson.id,
      topic_id: lesson.topicId,
      score: best,
      completed_at: now,
      updated_at: now,
    },
    { onConflict: "user_id,lesson_id" },
  );

  const topicLessons = lessonsForTopic(lesson.topicId);
  const [{ data: progressRows }, { data: masteryRow }] = await Promise.all([
    supabase
      .from("lesson_progress")
      .select("lesson_id, score, completed_at")
      .eq("user_id", user.id)
      .eq("topic_id", lesson.topicId),
    supabase
      .from("topic_mastery")
      .select("score")
      .eq("user_id", user.id)
      .eq("topic_id", lesson.topicId)
      .maybeSingle(),
  ]);
  const completed = new Map<string, number>();
  for (const r of progressRows ?? []) {
    if (r.completed_at) completed.set(r.lesson_id, r.score ?? 0);
  }
  const ids = topicLessons.map((l) => l.id);
  const topicScore = topicScoreFromLessons(ids, completed, masteryRow?.score ?? 0);
  const done = ids.filter((id) => completed.has(id)).length;

  await supabase.from("topic_mastery").upsert(
    {
      user_id: user.id,
      topic_id: lesson.topicId,
      score: topicScore,
      last_practiced_at: now,
      notes: `Lessons: ${done}/${ids.length} complete. Last: "${lesson.title}" scored ${score}.`,
    },
    { onConflict: "user_id,topic_id" },
  );

  revalidatePath("/dashboard");
  revalidatePath(`/learn/${lesson.topicId}`);
  return { score, topicScore, topicComplete: done === ids.length };
}
