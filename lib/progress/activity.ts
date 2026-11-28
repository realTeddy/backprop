/**
 * Activity / streak math. Runs in the browser so "today" and week boundaries
 * follow the learner's local timezone. Weeks start on Monday.
 */

export type ActivityDay = { key: string; date: Date; count: number; future: boolean };

export type ActivitySummary = {
  /** Columns of 7 days (Mon..Sun), oldest week first. */
  weeks: ActivityDay[][];
  activeDaysThisWeek: number;
  /** Consecutive weeks with ≥1 active day. The current week doesn't break it until it's over. */
  weekStreak: number;
  /** Consecutive active days ending today (or yesterday, if today is still open). */
  dayStreak: number;
  totalActiveDays: number;
  /** null when there has never been any activity. */
  daysSinceLastActive: number | null;
};

export function localDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function startOfWeek(d: Date): Date {
  const s = startOfDay(d);
  const dow = (s.getDay() + 6) % 7; // Mon=0 … Sun=6
  return addDays(s, -dow);
}

export function summarizeActivity(
  timestamps: string[],
  now: Date,
  weeksToShow = 16,
): ActivitySummary {
  const counts = new Map<string, number>();
  let last: Date | null = null;
  for (const ts of timestamps) {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) continue;
    const k = localDayKey(d);
    counts.set(k, (counts.get(k) ?? 0) + 1);
    if (!last || d > last) last = d;
  }

  const today = startOfDay(now);
  const thisWeek = startOfWeek(now);
  const firstWeek = addDays(thisWeek, -7 * (weeksToShow - 1));

  const weeks: ActivityDay[][] = [];
  for (let w = 0; w < weeksToShow; w++) {
    const col: ActivityDay[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(firstWeek, w * 7 + i);
      const key = localDayKey(date);
      col.push({ key, date, count: counts.get(key) ?? 0, future: date > today });
    }
    weeks.push(col);
  }

  let activeDaysThisWeek = 0;
  for (let i = 0; i < 7; i++) {
    if (counts.has(localDayKey(addDays(thisWeek, i)))) activeDaysThisWeek++;
  }

  const weekActive = (weekStart: Date) => {
    for (let i = 0; i < 7; i++) {
      if (counts.has(localDayKey(addDays(weekStart, i)))) return true;
    }
    return false;
  };
  let weekStreak = 0;
  let cursor = weekActive(thisWeek) ? thisWeek : addDays(thisWeek, -7);
  while (weekActive(cursor)) {
    weekStreak++;
    cursor = addDays(cursor, -7);
  }

  let dayStreak = 0;
  let day = counts.has(localDayKey(today)) ? today : addDays(today, -1);
  while (counts.has(localDayKey(day))) {
    dayStreak++;
    day = addDays(day, -1);
  }

  const daysSinceLastActive = last
    ? Math.round((today.getTime() - startOfDay(last).getTime()) / 86_400_000)
    : null;

  return {
    weeks,
    activeDaysThisWeek,
    weekStreak,
    dayStreak,
    totalActiveDays: counts.size,
    daysSinceLastActive,
  };
}

/** Turn the onboarding time budget into a sessions-per-week target (~1h each). */
export function weeklyDayGoal(timePerWeekMin: number | null | undefined): number {
  if (!timePerWeekMin || timePerWeekMin <= 0) return 3;
  return Math.min(7, Math.max(1, Math.round(timePerWeekMin / 60)));
}
