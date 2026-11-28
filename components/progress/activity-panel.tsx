"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { summarizeActivity, type ActivitySummary } from "@/lib/progress/activity";

const WEEKS = 16;

/**
 * Streaks, weekly goal and an activity heatmap. Computed on the client so
 * day boundaries match the learner's timezone.
 */
export function ActivityPanel(props: {
  timestamps: string[];
  weeklyGoal: number;
  nextTopic: { id: string; title: string } | null;
}) {
  const { timestamps, weeklyGoal, nextTopic } = props;
  const [summary, setSummary] = useState<ActivitySummary | null>(null);

  useEffect(() => {
    setSummary(summarizeActivity(timestamps, new Date(), WEEKS));
  }, [timestamps]);

  if (!summary) {
    return <div className="h-48 animate-pulse rounded-xl bg-neutral-100 dark:bg-neutral-900" />;
  }

  const goalMet = summary.activeDaysThisWeek >= weeklyGoal;
  const away = summary.daysSinceLastActive;

  return (
    <div className="space-y-4">
      {away !== null && away >= 7 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          <p className="flex-1">
            <span className="font-semibold">Welcome back!</span> It&apos;s been{" "}
            {away} days. You don&apos;t have to make up for lost time: one 15-minute
            session restarts your streak
            {nextTopic ? <> and moves <strong>{nextTopic.title}</strong> forward</> : null}.
          </p>
          {nextTopic && (
            <Link
              href={`/learn/${nextTopic.id}`}
              className="rounded-md bg-amber-600 px-3 py-1.5 font-medium text-white hover:bg-amber-500"
            >
              Start a 15-min session
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat
          label="This week"
          value={`${summary.activeDaysThisWeek}/${weeklyGoal}`}
          hint={goalMet ? "Weekly goal met ✓" : `${weeklyGoal - summary.activeDaysThisWeek} more day${weeklyGoal - summary.activeDaysThisWeek === 1 ? "" : "s"} to goal`}
          ring={Math.min(1, summary.activeDaysThisWeek / weeklyGoal)}
          tone={goalMet ? "emerald" : "blue"}
        />
        <Stat
          label="Week streak"
          value={String(summary.weekStreak)}
          hint={summary.weekStreak > 0 ? "weeks in a row" : "study once this week to start one"}
        />
        <Stat
          label="Day streak"
          value={String(summary.dayStreak)}
          hint={summary.dayStreak > 0 ? "days in a row" : "no active streak"}
        />
        <Stat
          label="Days studied"
          value={String(summary.totalActiveDays)}
          hint="all time"
        />
      </div>

      <div className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
        <div className="mb-3 flex items-center justify-between text-xs text-neutral-500">
          <span>Last {WEEKS} weeks</span>
          <span className="flex items-center gap-1">
            less
            {[0, 1, 3, 6, 10].map((n) => (
              <span key={n} className={`h-2.5 w-2.5 rounded-[3px] ${cellColor(n)}`} />
            ))}
            more
          </span>
        </div>
        <div className="flex gap-[3px] overflow-x-auto pb-1">
          {summary.weeks.map((week) => (
            <div key={week[0]!.key} className="flex flex-col gap-[3px]">
              {week.map((d) => (
                <span
                  key={d.key}
                  title={d.future ? "" : `${d.key}: ${d.count} activit${d.count === 1 ? "y" : "ies"}`}
                  className={`h-3 w-3 rounded-[3px] sm:h-3.5 sm:w-3.5 ${d.future ? "bg-transparent" : cellColor(d.count)}`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function cellColor(count: number): string {
  if (count === 0) return "bg-neutral-200 dark:bg-neutral-800";
  if (count < 3) return "bg-emerald-200 dark:bg-emerald-900";
  if (count < 6) return "bg-emerald-400 dark:bg-emerald-700";
  if (count < 10) return "bg-emerald-500 dark:bg-emerald-500";
  return "bg-emerald-700 dark:bg-emerald-300";
}

function Stat(props: {
  label: string;
  value: string;
  hint: string;
  ring?: number;
  tone?: "emerald" | "blue";
}) {
  const { label, value, hint, ring, tone = "blue" } = props;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
      {ring !== undefined && <Ring fraction={ring} tone={tone} />}
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wider text-neutral-500">{label}</p>
        <p className="text-xl font-semibold tabular-nums">{value}</p>
        <p className="truncate text-[11px] text-neutral-500">{hint}</p>
      </div>
    </div>
  );
}

export function Ring({
  fraction,
  tone = "blue",
  size = 40,
}: {
  fraction: number;
  tone?: "emerald" | "blue";
  size?: number;
}) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={5} className="stroke-neutral-200 dark:stroke-neutral-800" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        strokeWidth={5}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.max(0, Math.min(1, fraction)))}
        className={tone === "emerald" ? "stroke-emerald-500" : "stroke-blue-500"}
      />
    </svg>
  );
}
