import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Topic } from "@/lib/curriculum/graph";
import { loadCurriculum } from "@/lib/curriculum/graph";
import { masteryMap, MASTERY_UNLOCK_THRESHOLD } from "@/lib/curriculum/prerequisites";
import { missingPrerequisites } from "@/lib/curriculum/progress";
import { lessonsForTopic } from "@/lib/lessons/registry";

/** Topic page for topics with authored lessons: the unit's lesson list. */
export async function UnitOverview({
  topic,
  supabase,
  userId,
}: {
  topic: Topic;
  supabase: SupabaseClient;
  userId: string;
}) {
  const curriculum = loadCurriculum();
  const lessons = lessonsForTopic(topic.id);
  const [{ data: progressRows }, { data: masteryRows }, { count: chatCount }] = await Promise.all([
    supabase
      .from("lesson_progress")
      .select("lesson_id, current_step, score, completed_at, updated_at")
      .eq("user_id", userId)
      .eq("topic_id", topic.id),
    supabase.from("topic_mastery").select("topic_id, score").eq("user_id", userId),
    supabase
      .from("tutor_sessions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("topic_id", topic.id),
  ]);

  const mastery = masteryMap((masteryRows ?? []).map((r) => ({ topicId: r.topic_id, score: r.score })));
  const score = mastery.get(topic.id) ?? 0;
  const progress = new Map((progressRows ?? []).map((r) => [r.lesson_id as string, r]));
  const doneCount = lessons.filter((l) => progress.get(l.id)?.completed_at).length;
  const nextUp = lessons.find((l) => !progress.get(l.id)?.completed_at) ?? null;
  const missing = missingPrerequisites(topic, mastery);
  const totalMinutes = lessons.reduce((s, l) => s + l.minutes, 0);

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <div className="flex items-center gap-2 text-xs text-neutral-500">
          <Link href="/dashboard" className="hover:underline">
            Mastery map
          </Link>
          <span aria-hidden>/</span>
          <span>{topic.track}</span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">{topic.title}</h1>
        <p className="max-w-2xl text-neutral-600 dark:text-neutral-400">{topic.summary}</p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <div className="flex items-center gap-3">
            <div className="h-2 w-40 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
              <div
                className={`h-full ${score >= MASTERY_UNLOCK_THRESHOLD ? "bg-emerald-500" : "bg-indigo-500"}`}
                style={{ width: `${score}%` }}
              />
            </div>
            <span className="tabular-nums text-neutral-600 dark:text-neutral-400">mastery {score}/100</span>
          </div>
          <span className="text-neutral-500">
            {doneCount}/{lessons.length} lessons · about {totalMinutes} min
          </span>
        </div>
        {missing.length > 0 && (
          <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            Builds on {missing.map((p) => curriculum.byId.get(p)?.title ?? p).join(", ")}, which you haven&apos;t finished yet. You can still look around.
          </p>
        )}
      </header>

      {nextUp && (
        <Link
          href={`/learn/${topic.id}/${nextUp.slug}` as never}
          className="group block rounded-2xl border border-indigo-300 bg-gradient-to-br from-indigo-50 to-white p-6 shadow-sm transition hover:border-indigo-500 hover:shadow dark:border-indigo-800 dark:from-indigo-950/60 dark:to-neutral-950"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-400">
            {progress.get(nextUp.id) ? "Continue" : doneCount === 0 ? "Start here" : "Up next"} · Lesson {lessons.indexOf(nextUp) + 1}
          </p>
          <p className="mt-1 text-xl font-semibold">{nextUp.title}</p>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{nextUp.summary}</p>
          <p className="mt-3 text-sm font-medium text-indigo-700 group-hover:underline dark:text-indigo-300">
            {progress.get(nextUp.id) ? "Pick up where you left off" : "Start"} · {nextUp.minutes} min →
          </p>
        </Link>
      )}

      <ol className="relative space-y-3 border-l-2 border-neutral-200 pl-6 dark:border-neutral-800">
        {lessons.map((l, i) => {
          const p = progress.get(l.id);
          const done = Boolean(p?.completed_at);
          const started = Boolean(p) && !done;
          return (
            <li key={l.id} className="relative">
              <span
                className={`absolute -left-[35px] top-3 flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-semibold ${
                  done
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : started
                      ? "border-indigo-500 bg-white text-indigo-600 dark:bg-neutral-950"
                      : "border-neutral-300 bg-white text-neutral-500 dark:border-neutral-700 dark:bg-neutral-950"
                }`}
              >
                {done ? "✓" : i + 1}
              </span>
              <Link
                href={`/learn/${topic.id}/${l.slug}` as never}
                className="block rounded-xl border border-neutral-200 p-4 transition hover:border-neutral-400 dark:border-neutral-800 dark:hover:border-neutral-600"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-medium">{l.title}</p>
                  <span className="shrink-0 text-xs text-neutral-500">
                    {done ? `score ${p?.score ?? "–"}` : started ? "in progress" : `${l.minutes} min`}
                  </span>
                </div>
                <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{l.summary}</p>
              </Link>
            </li>
          );
        })}
      </ol>

      {(chatCount ?? 0) > 0 && (
        <p className="text-sm text-neutral-500">
          Your earlier chat with the AI tutor on this topic is still here:{" "}
          <Link href={`/learn/${topic.id}?chat=1` as never} className="underline">
            open the chat thread
          </Link>
          .
        </p>
      )}
    </div>
  );
}
