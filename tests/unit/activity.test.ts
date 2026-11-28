import { describe, expect, it } from "vitest";
import { localDayKey, summarizeActivity, weeklyDayGoal } from "@/lib/progress/activity";

// Local-time constructor keeps these tests timezone-independent.
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString();

describe("summarizeActivity", () => {
  // Thursday 2026-11-26
  const now = new Date(2026, 10, 26, 18);

  it("handles no activity", () => {
    const s = summarizeActivity([], now, 4);
    expect(s.weeks).toHaveLength(4);
    expect(s.weeks.every((w) => w.length === 7)).toBe(true);
    expect(s.weekStreak).toBe(0);
    expect(s.dayStreak).toBe(0);
    expect(s.daysSinceLastActive).toBeNull();
  });

  it("weeks start Monday and the last column contains today", () => {
    const s = summarizeActivity([], now, 2);
    expect(s.weeks[1]![0]!.date.getDay()).toBe(1);
    expect(s.weeks[1]!.map((d) => d.key)).toContain(localDayKey(now));
    expect(s.weeks[1]![6]!.future).toBe(true); // Sunday after "now"
  });

  it("computes day and week streaks", () => {
    const ts = [
      at(2026, 11, 26), at(2026, 11, 26, 9), // today ×2
      at(2026, 11, 25), at(2026, 11, 24), // Tue, Wed
      at(2026, 11, 18), // last week
      at(2026, 11, 3), // gap week (Nov 9–15 empty) breaks the streak before this
    ];
    const s = summarizeActivity(ts, now, 8);
    expect(s.dayStreak).toBe(3);
    expect(s.activeDaysThisWeek).toBe(3);
    expect(s.weekStreak).toBe(2);
    expect(s.totalActiveDays).toBe(5);
    expect(s.daysSinceLastActive).toBe(0);
    const today = s.weeks.at(-1)!.find((d) => d.key === localDayKey(now))!;
    expect(today.count).toBe(2);
  });

  it("keeps the week streak alive while the current week is still open", () => {
    const s = summarizeActivity([at(2026, 11, 18), at(2026, 11, 11)], now, 8);
    expect(s.activeDaysThisWeek).toBe(0);
    expect(s.weekStreak).toBe(2);
    expect(s.dayStreak).toBe(0);
    expect(s.daysSinceLastActive).toBe(8);
  });

  it("day streak may end yesterday", () => {
    const s = summarizeActivity([at(2026, 11, 25), at(2026, 11, 24)], now, 2);
    expect(s.dayStreak).toBe(2);
  });
});

describe("weeklyDayGoal", () => {
  it("converts minutes/week into ~1h sessions", () => {
    expect(weeklyDayGoal(180)).toBe(3);
    expect(weeklyDayGoal(20)).toBe(1);
    expect(weeklyDayGoal(1200)).toBe(7);
    expect(weeklyDayGoal(null)).toBe(3);
  });
});
