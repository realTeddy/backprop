import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { loadCurriculum } from "@/lib/curriculum/graph";
import { masteryMap, MASTERY_UNLOCK_THRESHOLD } from "@/lib/curriculum/prerequisites";
import { recommendNextTopics, topicStatus } from "@/lib/curriculum/progress";
import { closeTopicThread } from "./actions";
import { PROJECTS } from "@/lib/curriculum/projects";
import { buildTutorChatResumeState, type StoredTutorMessage } from "@/lib/ai/tutor-history";
import { deserializeStoredTutorMessage } from "@/lib/ai/tutor-stored-message";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { TutorChat } from "@/components/tutor-chat";
import { UnitOverview } from "@/components/lessons/unit-overview";
import { topicHasLessons } from "@/lib/lessons/registry";
import { PyodideCell } from "@/components/pyodide-cell";
import { ColabButton } from "@/components/colab-button";

export default async function LearnTopicPage({
  params,
  searchParams,
}: {
  params: Promise<{ topicId: string }>;
  searchParams: Promise<{ review?: string; chat?: string }>;
}) {
  const { topicId } = await params;
  const { review, chat } = await searchParams;
  const isReview = review === "1";
  const curriculum = loadCurriculum();
  const topic = curriculum.byId.get(topicId);
  if (!topic) notFound();

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Topics with authored lessons show the unit; the old chat stays reachable.
  const hasLessons = topicHasLessons(topic.id);
  if (hasLessons && chat !== "1" && !isReview) {
    return <UnitOverview topic={topic} supabase={supabase} userId={user.id} />;
  }

  const fallbackInitialUserMessage = isReview
    ? `I'd like a quick review of "${topic.title}" — 2–3 questions to check it's still fresh.`
    : `Let's work on "${topic.title}". Start where I am and adapt as we go.`;

  const [{ data: latestSession }, { data: masteryRows }] = await Promise.all([
    isReview
      ? Promise.resolve({ data: null })
      : supabase
          .from("tutor_sessions")
          .select("id, ended_at")
          .eq("user_id", user.id)
          .eq("topic_id", topic.id)
          .order("started_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
    supabase.from("topic_mastery").select("topic_id, score").eq("user_id", user.id),
  ]);

  const mastery = masteryMap(
    (masteryRows ?? []).map((r) => ({ topicId: r.topic_id, score: r.score })),
  );
  const score = mastery.get(topic.id) ?? 0;
  const status = topicStatus(topic, mastery);
  const isMastered = score >= MASTERY_UNLOCK_THRESHOLD;
  const sessionClosed = Boolean(latestSession?.ended_at);
  const nextTopics = recommendNextTopics(curriculum, mastery, {
    justCompleted: topic.id,
  });

  let storedMessages: StoredTutorMessage[] = [];
  if (latestSession) {
    const { data: rows } = await supabase
      .from("tutor_messages")
      .select("id, role, content, created_at")
      .eq("session_id", latestSession.id)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });

    storedMessages = (rows ?? []).map((row) => {
      const { plaintext, parts } = deserializeStoredTutorMessage(row.content ?? "");
      return { id: row.id, role: row.role, plaintext, parts };
    });
  }

  // A closed thread is shown read-only; the live chat starts fresh.
  const resumeState = buildTutorChatResumeState({
    sessionId: sessionClosed ? null : (latestSession?.id ?? null),
    storedMessages: sessionClosed ? [] : storedMessages,
    fallbackInitialUserMessage,
  });
  const pastThread = sessionClosed
    ? buildTutorChatResumeState({ sessionId: latestSession!.id, storedMessages })
    : null;

  const project = topic.project ? PROJECTS[topic.project] : undefined;

  const tutorCapability = {
    inlinePyodideAllowed: true,
    staticProjectRuntime: project?.runtime ?? null,
  };

  return (
    <div className="space-y-8">
      {hasLessons ? (
        <p className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-2 text-sm dark:border-indigo-800 dark:bg-indigo-950/40">
          This is your earlier chat thread. The topic now has interactive lessons:{" "}
          <Link href={`/learn/${topic.id}`} className="font-medium underline">
            go to the lessons
          </Link>
          .
        </p>
      ) : (
        <p className="rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
          Interactive lessons for this topic aren&apos;t written yet. Until then, you can learn it with the AI tutor below.
        </p>
      )}
      <header className="space-y-3">
        <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-neutral-500">
          <Link href="/dashboard" className="hover:underline">
            Mastery map
          </Link>
          <span aria-hidden>/</span>
          <span>{topic.track}</span>
        </div>
        <h1 className="text-2xl font-semibold">{topic.title}</h1>
        <p className="text-neutral-600 dark:text-neutral-400">{topic.summary}</p>
        <div className="flex items-center gap-3">
          <div className="h-2 max-w-xs flex-1 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
            <div
              className={`h-full ${isMastered ? "bg-emerald-500" : "bg-blue-500"}`}
              style={{ width: `${score}%` }}
            />
          </div>
          <span className="text-sm tabular-nums text-neutral-600 dark:text-neutral-400">
            {score}/100
          </span>
          <StatusBadge status={status} />
        </div>
        {topic.prerequisites.length > 0 && (
          <p className="text-xs text-neutral-500">
            Builds on:{" "}
            {topic.prerequisites.map((p, i) => (
              <span key={p}>
                {i > 0 && ", "}
                <Link href={`/learn/${p}`} className="hover:underline">
                  {curriculum.byId.get(p)?.title ?? p}
                </Link>
              </span>
            ))}
          </p>
        )}
      </header>

      {sessionClosed && !isReview ? (
        <section className="space-y-4 rounded-xl border border-emerald-300 bg-emerald-50 p-5 dark:border-emerald-800 dark:bg-emerald-950/40">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
              Topic complete
            </p>
            <p className="text-lg font-semibold">
              You finished {topic.title} with {score}/100.
            </p>
          </div>
          <NextTopicLinks topics={nextTopics} />
          <div className="flex flex-wrap gap-4 text-sm">
            <Link href={`/learn/${topic.id}?review=1`} className="underline">
              Start a fresh review thread
            </Link>
            <Link href="/dashboard" className="text-neutral-600 underline dark:text-neutral-400">
              Back to mastery map
            </Link>
          </div>
          {pastThread && pastThread.initialMessages.length > 0 && (
            <details className="rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-950">
              <summary className="cursor-pointer text-sm text-neutral-600 dark:text-neutral-400">
                View the finished thread ({pastThread.initialMessages.length} messages)
              </summary>
              <div className="mt-4">
                <TutorChat
                  mode="teach"
                  topicId={topic.id}
                  readOnly
                  initialMessages={pastThread.initialMessages}
                  initialSessionId={pastThread.sessionId}
                />
              </div>
            </details>
          )}
        </section>
      ) : (
        <>
          {isMastered && !isReview && storedMessages.length > 0 && (
            <section className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm dark:border-emerald-800 dark:bg-emerald-950/40">
              <p className="flex-1">
                <span className="font-semibold">You&apos;ve already mastered this topic.</span>{" "}
                Close this thread to lock in the win and move on
                {nextTopics[0] ? <> to <strong>{nextTopics[0].title}</strong></> : null}.
              </p>
              <form action={closeTopicThread}>
                <input type="hidden" name="topicId" value={topic.id} />
                <button
                  type="submit"
                  className="rounded-md bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-500"
                >
                  Mark complete
                </button>
              </form>
            </section>
          )}
          <section className="space-y-3">
            <h2 className="text-xs font-medium uppercase tracking-wider text-neutral-500">
              {isReview ? "Review" : "Tutor"}
            </h2>
            <TutorChat
              key={`${topic.id}:${resumeState.sessionId ?? "new"}:${isReview ? "review" : "learn"}`}
              mode="teach"
              topicId={topic.id}
              capability={tutorCapability}
              initialMessages={resumeState.initialMessages}
              initialSessionId={resumeState.sessionId}
              initialUserMessage={resumeState.initialUserMessage}
            />
          </section>
        </>
      )}

      {project && project.runtime === "pyodide" && (
        <section className="space-y-2">
          <h2 className="text-xs font-medium uppercase tracking-wider text-neutral-500">
            Practice cell
          </h2>
          <PyodideCell initialCode={project.starter ?? ""} />
        </section>
      )}

      {project && project.runtime === "colab" && project.notebook && (
        <section className="space-y-3 rounded-lg border border-neutral-300 p-4 dark:border-neutral-700">
          <h2 className="text-xs font-medium uppercase tracking-wider text-neutral-500">
            Training run
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            This project trains beyond what Pyodide can handle in-browser.
            Open the pre-populated notebook on your free Colab runtime, then
            paste the final loss / sample output back here so the tutor can
            score your work.
          </p>
          <ColabButton notebook={project.notebook} />
        </section>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: ReturnType<typeof topicStatus> }) {
  const styles: Record<typeof status, string> = {
    mastered: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    "in-progress": "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
    ready: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    locked: "bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300",
  };
  const label = { mastered: "Mastered", "in-progress": "In progress", ready: "Ready", locked: "Locked" }[status];
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${styles[status]}`}>
      {label}
    </span>
  );
}

function NextTopicLinks({
  topics,
}: {
  topics: Array<{ id: string; title: string; summary: string }>;
}) {
  if (topics.length === 0) {
    return <p className="text-sm">Nothing new is unlocked yet. Check the mastery map.</p>;
  }
  const [primary, ...rest] = topics;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href={`/learn/${primary!.id}`}
        className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
      >
        Next: {primary!.title} →
      </Link>
      {rest.map((t) => (
        <Link
          key={t.id}
          href={`/learn/${t.id}`}
          className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900"
        >
          {t.title}
        </Link>
      ))}
    </div>
  );
}
