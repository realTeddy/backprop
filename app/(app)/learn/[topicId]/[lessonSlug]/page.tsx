import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { loadCurriculum } from "@/lib/curriculum/graph";
import { getLesson, lessonsForTopic, nextLesson } from "@/lib/lessons/registry";
import { loadLessonContent } from "@/lib/lessons/content";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LessonShell } from "@/components/lessons/runtime";
import { lessonComponents } from "@/components/lessons/mdx-components";
import { LessonHelp } from "@/components/lessons/lesson-help";

export default async function LessonPage({
  params,
}: {
  params: Promise<{ topicId: string; lessonSlug: string }>;
}) {
  const { topicId, lessonSlug } = await params;
  const topic = loadCurriculum().byId.get(topicId);
  const lesson = getLesson(topicId, lessonSlug);
  if (!topic || !lesson) notFound();
  const Content = await loadLessonContent(lesson.id);
  if (!Content) notFound();

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: progress }, { data: events }] = await Promise.all([
    supabase
      .from("lesson_progress")
      .select("current_step, completed_at")
      .eq("user_id", user.id)
      .eq("lesson_id", lesson.id)
      .maybeSingle(),
    supabase
      .from("lesson_events")
      .select("exercise_id, kind, correct")
      .eq("user_id", user.id)
      .eq("lesson_id", lesson.id)
      .not("exercise_id", "is", null),
  ]);

  const solved = [
    ...new Set(
      (events ?? [])
        .filter((e) => (e.kind === "answer" && e.correct) || e.kind === "reveal")
        .map((e) => e.exercise_id as string),
    ),
  ];
  const completedBefore = Boolean(progress?.completed_at);
  // A finished lesson opens fully revealed for review.
  const resumeStep = completedBefore ? Number.MAX_SAFE_INTEGER : (progress?.current_step ?? 0);

  const all = lessonsForTopic(topic.id);
  const index = all.findIndex((l) => l.id === lesson.id);
  const next = nextLesson(lesson.id);

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-6 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
          <Link href="/dashboard" className="hover:underline">
            Mastery map
          </Link>
          <span aria-hidden>/</span>
          <Link href={`/learn/${topic.id}`} className="hover:underline">
            {topic.title}
          </Link>
          <span aria-hidden>/</span>
          <span>
            Lesson {index + 1} of {all.length}
          </span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">{lesson.title}</h1>
        <p className="text-neutral-600 dark:text-neutral-400">{lesson.summary}</p>
        {completedBefore && (
          <p className="text-xs text-emerald-700 dark:text-emerald-400">
            You finished this lesson already. Everything is open for review.
          </p>
        )}
      </header>

      <LessonShell
        lessonId={lesson.id}
        initialSolved={solved}
        resumeStep={resumeStep}
        nextHref={next ? `/learn/${topic.id}/${next.slug}` : null}
        nextTitle={next?.title ?? null}
        topicHref={`/learn/${topic.id}`}
        completedBefore={completedBefore}
      >
        <Content components={lessonComponents} />
        <LessonHelp lessonId={lesson.id} lessonTitle={lesson.title} />
      </LessonShell>
    </div>
  );
}
