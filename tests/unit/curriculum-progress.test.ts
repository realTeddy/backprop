import { describe, expect, it } from "vitest";
import { loadCurriculum } from "@/lib/curriculum/graph";
import { masteryMap } from "@/lib/curriculum/prerequisites";
import {
  journeyProgress,
  milestones,
  recommendNextTopics,
  reviewDue,
  topicStatus,
} from "@/lib/curriculum/progress";
import { normalizeTopicId, topicWithAncestors } from "@/lib/curriculum/topic-id";

const curriculum = loadCurriculum();

// Mirrors the real learner export that motivated this change.
const learner = masteryMap([
  { topicId: "vectors-basics", score: 92 },
  { topicId: "matrices-basics", score: 82 },
  { topicId: "matmul-shapes", score: 84 },
  { topicId: "numpy-fluency", score: 38 },
  { topicId: "derivatives", score: 72 },
  { topicId: "partial-derivatives", score: 72 },
  { topicId: "chain-rule", score: 52 },
]);

describe("normalizeTopicId", () => {
  it.each([
    ["vectors-basics", "vectors-basics"],
    ["math/vectors-basics", "vectors-basics"],
    ["math.matmul-shapes", "matmul-shapes"],
    ["math|matmul-shapes", "matmul-shapes"],
    ["math_matrices-basics", "matrices-basics"],
    ["  Chain-Rule ", "chain-rule"],
  ])("maps %s → %s", (raw, expected) => {
    expect(normalizeTopicId(raw, curriculum)).toBe(expected);
  });

  it("rejects unknown ids and partial-word suffixes", () => {
    expect(normalizeTopicId("quantum-physics", curriculum)).toBeNull();
    expect(normalizeTopicId("xsvd", curriculum)).toBeNull();
  });
});

describe("topicWithAncestors", () => {
  it("includes the topic and transitive prerequisites only", () => {
    const s = topicWithAncestors("chain-rule", curriculum);
    expect([...s].sort()).toEqual(
      ["chain-rule", "derivatives", "partial-derivatives", "vectors-basics"].sort(),
    );
    expect(s.has("matrices-basics")).toBe(false);
  });
});

describe("topicStatus", () => {
  it("classifies topics", () => {
    const t = (id: string) => curriculum.byId.get(id)!;
    expect(topicStatus(t("vectors-basics"), learner)).toBe("mastered");
    expect(topicStatus(t("chain-rule"), learner)).toBe("in-progress");
    expect(topicStatus(t("gradient-descent"), learner)).toBe("ready");
    expect(topicStatus(t("backprop-by-hand"), learner)).toBe("locked");
  });
});

describe("recommendNextTopics", () => {
  it("prefers in-progress topics, closest to mastery first", () => {
    const ids = recommendNextTopics(curriculum, learner).map((t) => t.id);
    expect(ids.slice(0, 2)).toEqual(["chain-rule", "numpy-fluency"]);
  });

  it("puts topics unlocked by the just-completed topic first", () => {
    const after = new Map(learner);
    after.set("chain-rule", 85);
    const ids = recommendNextTopics(curriculum, after, { justCompleted: "chain-rule" }).map(
      (t) => t.id,
    );
    expect(ids[0]).toBe("jacobians");
    expect(ids).not.toContain("chain-rule");
  });

  it("never suggests locked or mastered topics", () => {
    for (const t of recommendNextTopics(curriculum, learner, { limit: 50 })) {
      const s = topicStatus(t, learner);
      expect(s === "ready" || s === "in-progress").toBe(true);
    }
  });
});

describe("journeyProgress", () => {
  it("counts required topics and gives partial credit", () => {
    const j = journeyProgress(curriculum, learner);
    const required = curriculum.topics.filter((t) => !t.optional).length;
    expect(j.total).toBe(required);
    expect(j.mastered).toBe(5);
    expect(j.percent).toBeGreaterThan(Math.round((5 / required) * 100));
    expect(journeyProgress(curriculum, new Map()).percent).toBe(0);
  });
});

describe("milestones", () => {
  it("lists non-optional project topics ending with small-gpt", () => {
    const m = milestones(curriculum, learner);
    expect(m.at(-1)?.topic.id).toBe("small-gpt");
    expect(m.some((x) => x.topic.optional)).toBe(false);
    const numpy = m.find((x) => x.topic.id === "numpy-fluency")!;
    expect(numpy.required).toBe(4);
    expect(numpy.done).toBe(3);
    expect(numpy.reached).toBe(false);
  });
});

describe("reviewDue", () => {
  it("returns stale mastered topics, stalest first", () => {
    const now = new Date("2026-11-28T00:00:00Z");
    const due = reviewDue(
      curriculum,
      [
        { topicId: "vectors-basics", score: 92, lastPracticedAt: "2026-05-27T00:00:00Z" },
        { topicId: "derivatives", score: 72, lastPracticedAt: "2026-07-12T00:00:00Z" },
        { topicId: "chain-rule", score: 52, lastPracticedAt: "2026-08-21T00:00:00Z" },
        { topicId: "matmul-shapes", score: 84, lastPracticedAt: "2026-11-20T00:00:00Z" },
      ],
      now,
    );
    expect(due.map((d) => d.topic.id)).toEqual(["vectors-basics", "derivatives"]);
  });
});
