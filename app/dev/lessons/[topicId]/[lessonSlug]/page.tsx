import { notFound } from "next/navigation";
import { getLesson, nextLesson } from "@/lib/lessons/registry";
import { loadLessonContent } from "@/lib/lessons/content";
import { LessonShell } from "@/components/lessons/runtime";
import { lessonComponents } from "@/components/lessons/mdx-components";

/**
 * Development-only lesson preview: renders a lesson without signing in or
 * touching the database (logging calls fail quietly). 404s in production.
 *   /dev/lessons/chain-rule/welcome-back            → step by step
 *   /dev/lessons/chain-rule/welcome-back?all=1      → every step revealed
 */
export default async function LessonPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ topicId: string; lessonSlug: string }>;
  searchParams: Promise<{ all?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { topicId, lessonSlug } = await params;
  const { all } = await searchParams;
  const lesson = getLesson(topicId, lessonSlug);
  if (!lesson) notFound();
  const Content = await loadLessonContent(lesson.id);
  if (!Content) notFound();
  const next = nextLesson(lesson.id);

  return (
    <main className="mx-auto max-w-3xl px-6 py-8">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-600">Preview (dev only)</p>
      <h1 className="mb-6 text-3xl font-semibold tracking-tight">{lesson.title}</h1>
      <LessonShell
        lessonId={lesson.id}
        initialSolved={[]}
        resumeStep={all ? Number.MAX_SAFE_INTEGER : 0}
        nextHref={next ? `/dev/lessons/${topicId}/${next.slug}` : null}
        nextTitle={next?.title ?? null}
        topicHref={`/learn/${topicId}`}
        completedBefore={false}
      >
        <Content components={lessonComponents} />
      </LessonShell>
    </main>
  );
}
