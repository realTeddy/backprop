import Link from "next/link";
import type { CompleteTopicOutput, MasteryUpdate } from "@/lib/ai/topic-completion";

const THRESHOLD = 70;

/** Small inline chip shown when the tutor records progress mid-conversation. */
export function MasteryChip({ update }: { update: MasteryUpdate }) {
  const mastered = update.score >= THRESHOLD;
  return (
    <div
      className={`mt-2 flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
        mastered
          ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
          : "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200"
      }`}
      title={update.rationale}
    >
      <span aria-hidden>{mastered ? "★" : "↑"}</span>
      <span className="font-medium">{update.title}</span>
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
        <span
          className={`block h-full ${mastered ? "bg-emerald-500" : "bg-blue-500"}`}
          style={{ width: `${update.score}%` }}
        />
      </span>
      <span className="tabular-nums">{update.score}/100</span>
    </div>
  );
}

/** Shown when the tutor closes the topic's thread. */
export function TopicCompleteCard({
  completion,
}: {
  completion: Extract<CompleteTopicOutput, { ok: true }>;
}) {
  const [primary, ...rest] = completion.next;
  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-emerald-300 bg-gradient-to-br from-emerald-50 to-white dark:border-emerald-800 dark:from-emerald-950 dark:to-neutral-950">
      <div className="space-y-1 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
          Topic complete · {completion.score}/100
        </p>
        <p className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
          {completion.title} mastered 🎉
        </p>
        <p className="text-sm text-neutral-700 dark:text-neutral-300">{completion.summary}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-emerald-200 bg-white/60 p-3 dark:border-emerald-900 dark:bg-neutral-950/60">
        {primary ? (
          <Link
            href={`/learn/${primary.id}`}
            className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500"
          >
            Next: {primary.title} →
          </Link>
        ) : null}
        {rest.map((t) => (
          <Link
            key={t.id}
            href={`/learn/${t.id}`}
            className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:border-neutral-500 dark:border-neutral-700"
          >
            {t.title}
          </Link>
        ))}
        <Link
          href="/dashboard"
          className="ml-auto text-sm text-neutral-600 hover:underline dark:text-neutral-400"
        >
          See your progress
        </Link>
      </div>
    </div>
  );
}
