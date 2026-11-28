import { lessonsForTopic, topicHasLessons } from "@/lib/lessons/registry";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadCurriculum, type Topic } from "@/lib/curriculum/graph";
import { masteryMap, MASTERY_UNLOCK_THRESHOLD } from "@/lib/curriculum/prerequisites";
import {
  journeyProgress,
  milestones,
  missingPrerequisites,
  recommendNextTopics,
  reviewDue,
  topicStatus,
  type TopicStatus,
} from "@/lib/curriculum/progress";
import { weeklyDayGoal } from "@/lib/progress/activity";
import { ActivityPanel, Ring } from "@/components/progress/activity-panel";

const ACTIVITY_WINDOW_DAYS = 200;

function activityWindowStart(): string {
  return new Date(Date.now() - ACTIVITY_WINDOW_DAYS * 86_400_000).toISOString();
}

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: onboarding } = await supabase
    .from("onboarding_responses")
    .select("completed_at, time_per_week_min")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!onboarding?.completed_at) redirect("/onboarding");

  const since = activityWindowStart();
  const [masteryRes, assessmentsRes, messagesRes, lessonEventsRes, lessonProgressRes] = await Promise.all([
    supabase
      .from("topic_mastery")
      .select("topic_id, score, last_practiced_at, notes")
      .eq("user_id", user.id),
    supabase
      .from("assessments")
      .select("created_at")
      .eq("user_id", user.id)
      .gte("created_at", since),
    // RLS limits this to the learner's own sessions.
    supabase
      .from("tutor_messages")
      .select("created_at")
      .eq("role", "user")
      .gte("created_at", since),
    supabase
      .from("lesson_events")
      .select("created_at")
      .eq("user_id", user.id)
      .in("kind", ["answer", "step"])
      .gte("created_at", since),
    supabase
      .from("lesson_progress")
      .select("lesson_id, completed_at")
      .eq("user_id", user.id),
  ]);
  if (masteryRes.error) throw masteryRes.error;

  const curriculum = loadCurriculum();
  const rows = masteryRes.data ?? [];
  const mastery = masteryMap(rows.map((r) => ({ topicId: r.topic_id, score: r.score })));
  const notes = new Map(rows.map((r) => [r.topic_id, r.notes as string | null]));

  const journey = journeyProgress(curriculum, mastery);
  const recommended = recommendNextTopics(curriculum, mastery, { limit: 3 });
  const upNextIds = new Set(recommended.map((t) => t.id));
  const [next] = recommended;
  const stones = milestones(curriculum, mastery);
  const nextStone = stones.find((m) => !m.reached) ?? null;
  const review = reviewDue(
    curriculum,
    rows.map((r) => ({
      topicId: r.topic_id,
      score: r.score,
      lastPracticedAt: r.last_practiced_at,
    })),
    new Date(),
  ).slice(0, 4);

  const timestamps = [
    ...(assessmentsRes.data ?? []).map((r) => r.created_at as string),
    ...(messagesRes.data ?? []).map((r) => r.created_at as string),
    ...(lessonEventsRes.data ?? []).map((r) => r.created_at as string),
  ];

  // For a topic with authored lessons, "continue" goes straight to the next lesson.
  const lessonState = new Map(
    (lessonProgressRes.data ?? []).map((r) => [r.lesson_id as string, Boolean(r.completed_at)]),
  );
  const nextTopicLessons = next ? lessonsForTopic(next.id) : [];
  const nextLessonUp = nextTopicLessons.find((l) => !lessonState.get(l.id)) ?? null;
  const nextHref = nextLessonUp ? `/learn/${next!.id}/${nextLessonUp.slug}` : next ? `/learn/${next.id}` : "/dashboard";

  const tracks: Array<{ key: "math" | "code"; label: string }> = [
    { key: "math", label: "Math" },
    { key: "code", label: "Code" },
  ];

  return (
    <div className="space-y-10">
      {/* Hero: what to do next + overall journey */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-neutral-200 bg-gradient-to-br from-blue-50 to-white p-6 md:col-span-2 dark:border-neutral-800 dark:from-blue-950/40 dark:to-neutral-950">
          {next ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-blue-700 dark:text-blue-400">
                {(mastery.get(next.id) ?? 0) > 0 ? "Pick up where you left off" : "Up next"}
              </p>
              <h1 className="text-2xl font-semibold">{next.title}</h1>
              <p className="line-clamp-2 text-sm text-neutral-600 dark:text-neutral-400">
                {notes.get(next.id) ?? next.summary}
              </p>
              <ScoreBar score={mastery.get(next.id) ?? 0} />
              {nextLessonUp && (
                <p className="text-sm">
                  <span className="text-neutral-500">
                    Lesson {nextTopicLessons.indexOf(nextLessonUp) + 1} of {nextTopicLessons.length}:
                  </span>{" "}
                  <span className="font-medium">{nextLessonUp.title}</span>
                  <span className="text-neutral-500"> · {nextLessonUp.minutes} min</span>
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={nextHref as never}
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
                >
                  {(mastery.get(next.id) ?? 0) > 0 ? "Continue" : "Start"} →
                </Link>
                {recommended.slice(1).map((t) => (
                  <Link
                    key={t.id}
                    href={`/learn/${t.id}`}
                    className="text-sm text-neutral-600 hover:underline dark:text-neutral-400"
                  >
                    or {t.title}
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <h1 className="text-2xl font-semibold">Everything unlocked is mastered 🎉</h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                Review a topic below or revisit a project.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-neutral-200 p-6 text-center dark:border-neutral-800">
          <div className="relative">
            <Ring fraction={journey.percent / 100} tone="emerald" size={112} />
            <span className="absolute inset-0 flex items-center justify-center text-2xl font-semibold tabular-nums">
              {journey.percent}%
            </span>
          </div>
          <div>
            <p className="text-sm font-medium">of the way to your own GPT</p>
            <p className="text-xs text-neutral-500">
              {journey.mastered} of {journey.total} topics mastered
            </p>
          </div>
        </div>
      </section>

      <ActivityPanel
        timestamps={timestamps}
        weeklyGoal={weeklyDayGoal(onboarding.time_per_week_min as number | null)}
        nextTopic={next ? { id: next.id, title: next.title } : null}
      />

      {/* Milestones: project topics on the path to small-gpt */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-medium uppercase tracking-wider text-neutral-500">
            Milestones
          </h2>
          {nextStone && (
            <p className="text-xs text-neutral-500">
              Next: <span className="font-medium">{nextStone.topic.title}</span> ·{" "}
              {nextStone.required - nextStone.done} topic
              {nextStone.required - nextStone.done === 1 ? "" : "s"} to go
            </p>
          )}
        </div>
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {stones.map((m) => {
            const isNext = m === nextStone;
            return (
              <li
                key={m.topic.id}
                className={`rounded-xl border p-3 ${
                  m.reached
                    ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40"
                    : isNext
                      ? "border-blue-400 ring-2 ring-blue-500/30 dark:border-blue-700"
                      : "border-neutral-200 dark:border-neutral-800"
                }`}
              >
                <p className="text-lg" aria-hidden>
                  {m.reached ? "🏆" : isNext ? "🎯" : "🔒"}
                </p>
                <p className="mt-1 text-xs font-medium leading-snug">{m.topic.title}</p>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className={`h-full ${m.reached ? "bg-emerald-500" : "bg-blue-500"}`}
                    style={{ width: `${Math.round((m.done / m.required) * 100)}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] tabular-nums text-neutral-500">
                  {m.done}/{m.required} topics
                </p>
              </li>
            );
          })}
        </ol>
      </section>

      {review.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-medium uppercase tracking-wider text-neutral-500">
            Keep it fresh
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Mastered a while ago. A 5-minute review locks them in.
          </p>
          <div className="flex flex-wrap gap-2">
            {review.map(({ topic, daysSince }) => (
              <Link
                key={topic.id}
                href={`/learn/${topic.id}?review=1`}
                className="rounded-full border border-neutral-300 px-3 py-1.5 text-sm hover:border-neutral-500 dark:border-neutral-700"
              >
                ↻ {topic.title}{" "}
                <span className="text-xs text-neutral-500">· {daysSince}d ago</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Full mastery map */}
      <section className="space-y-2">
        <h2 className="text-2xl font-semibold">Mastery map</h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Topics unlock once their prerequisites reach {MASTERY_UNLOCK_THRESHOLD}/100.
          Each topic has its own tutor thread that closes when you master it.
        </p>
      </section>

      {tracks.map(({ key, label }) => {
        const topics = curriculum.topics.filter((t) => t.track === key);
        const done = topics.filter((t) => (mastery.get(t.id) ?? 0) >= MASTERY_UNLOCK_THRESHOLD).length;
        return (
          <section key={key} className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-lg font-medium uppercase tracking-wider text-neutral-500">
                {label}
              </h3>
              <span className="text-xs tabular-nums text-neutral-500">
                {done}/{topics.length} mastered
              </span>
            </div>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {topics.map((t) => (
                <li key={t.id}>
                  <TopicCard
                    topic={t}
                    score={mastery.get(t.id) ?? 0}
                    status={topicStatus(t, mastery)}
                    upNext={upNextIds.has(t.id)}
                    missing={missingPrerequisites(t, mastery).map(
                      (id) => curriculum.byId.get(id)?.title ?? id,
                    )}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function ScoreBar({ score }: { score: number }) {
  const mastered = score >= MASTERY_UNLOCK_THRESHOLD;
  return (
    <div className="flex max-w-md items-center gap-3">
      <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
        <div
          className={`h-full ${mastered ? "bg-emerald-500" : "bg-blue-500"}`}
          style={{ width: `${score}%` }}
        />
        {/* unlock marker */}
        <div
          className="absolute inset-y-0 w-px bg-neutral-500/60"
          style={{ left: `${MASTERY_UNLOCK_THRESHOLD}%` }}
          aria-hidden
        />
      </div>
      <span className="text-xs tabular-nums text-neutral-500">
        {score}/100
        {!mastered && ` · ${MASTERY_UNLOCK_THRESHOLD - score} to unlock`}
      </span>
    </div>
  );
}

const STATUS_LABEL: Record<TopicStatus, string> = {
  mastered: "Mastered",
  "in-progress": "In progress",
  ready: "Ready",
  locked: "Locked",
};

const STATUS_STYLE: Record<TopicStatus, string> = {
  mastered: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  "in-progress": "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  ready: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  locked: "bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400",
};

function TopicCard(props: {
  topic: Topic;
  score: number;
  status: TopicStatus;
  upNext: boolean;
  missing: string[];
}) {
  const { topic, score, status, upNext, missing } = props;
  const unlocked = status !== "locked";
  const mastered = status === "mastered";
  const base =
    "block h-full rounded-lg border p-4 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500";
  const tone = !unlocked
    ? "border-neutral-200 bg-neutral-50 opacity-60 cursor-not-allowed dark:border-neutral-800 dark:bg-neutral-950"
    : upNext
      ? "border-blue-400 bg-white ring-2 ring-blue-500/20 hover:border-blue-500 dark:border-blue-700 dark:bg-neutral-900"
      : mastered
        ? "border-emerald-200 bg-white hover:border-emerald-400 dark:border-emerald-900 dark:bg-neutral-900"
        : "border-neutral-300 bg-white hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:hover:border-neutral-500";

  const card = (
    <div className={`${base} ${tone}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-medium leading-snug">
          {mastered && <span className="mr-1 text-emerald-600">✓</span>}
          {topic.title}
        </h3>
        <div className="flex shrink-0 gap-1">
          {upNext && (
            <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-medium text-white">
              Up next
            </span>
          )}
          {topicHasLessons(topic.id) && (
            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-medium text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
              Interactive
            </span>
          )}
          {topic.optional && (
            <span className="rounded bg-neutral-200 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
              optional
            </span>
          )}
        </div>
      </div>
      <p className="mt-2 line-clamp-3 text-xs text-neutral-600 dark:text-neutral-400">
        {topic.summary}
      </p>
      <div className="mt-3 flex items-center gap-2">
        <div
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
          aria-label="mastery"
        >
          <div
            className={`h-full ${mastered ? "bg-emerald-500" : "bg-blue-500"}`}
            style={{ width: `${score}%` }}
          />
        </div>
        <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${STATUS_STYLE[status]}`}>
          {STATUS_LABEL[status]}
        </span>
        <span className="text-xs tabular-nums text-neutral-500">{score}</span>
      </div>
      {!unlocked && missing.length > 0 && (
        <p className="mt-2 text-[11px] text-neutral-500">Needs: {missing.join(", ")}</p>
      )}
    </div>
  );

  if (!unlocked) return card;
  return <Link href={`/learn/${topic.id}`}>{card}</Link>;
}
