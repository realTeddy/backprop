import { describe, expect, it } from "vitest";
import { exerciseCredit, lessonScore, topicScoreFromLessons } from "@/lib/lessons/scoring";

const a = (correct: boolean) => ({ exercise_id: "e", kind: "answer", correct });

describe("exerciseCredit", () => {
  it("rewards first-try answers most", () => {
    expect(exerciseCredit([a(true)])).toBe(1);
    expect(exerciseCredit([a(false), a(true)])).toBe(0.75);
    expect(exerciseCredit([a(false), { exercise_id: "e", kind: "hint", correct: null }, a(true)])).toBe(0.6);
    expect(exerciseCredit([a(false), { exercise_id: "e", kind: "reveal", correct: null }])).toBe(0.3);
    expect(exerciseCredit([a(false)])).toBe(0);
  });
});

describe("lessonScore", () => {
  it("averages exercises and ignores step events", () => {
    expect(
      lessonScore([
        { exercise_id: "a", kind: "answer", correct: true },
        { exercise_id: "b", kind: "answer", correct: false },
        { exercise_id: "b", kind: "answer", correct: true },
        { exercise_id: null, kind: "step", correct: null },
      ]),
    ).toBe(88);
    expect(lessonScore([])).toBe(100);
  });
});

describe("topicScoreFromLessons", () => {
  const ids = ["l1", "l2"];
  it("caps below the unlock threshold until all lessons are done", () => {
    expect(topicScoreFromLessons(ids, new Map([["l1", 100]]), 0)).toBe(50);
    expect(topicScoreFromLessons(ids, new Map([["l1", 100], ["l2", 100]]), 0)).toBe(100);
  });
  it("never lowers an earlier score", () => {
    expect(topicScoreFromLessons(ids, new Map([["l1", 60]]), 52)).toBe(52);
  });
});
