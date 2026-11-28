import { describe, expect, it } from "vitest";
import { findMasteryUpdates, findTopicCompletion } from "@/lib/ai/topic-completion";

describe("findTopicCompletion", () => {
  it("returns the ok payload of a finished complete_topic call", () => {
    const output = {
      ok: true as const,
      topic_id: "chain-rule",
      title: "Chain rule",
      score: 85,
      summary: "Can chain derivatives through a graph.",
      next: [{ id: "jacobians", title: "Jacobians", summary: "…" }],
    };
    expect(
      findTopicCompletion([
        { type: "text" },
        { type: "tool-complete_topic", state: "output-available", output },
      ]),
    ).toEqual(output);
  });

  it("ignores errors and pending calls", () => {
    expect(
      findTopicCompletion([
        { type: "tool-complete_topic", state: "input-available" },
        { type: "tool-complete_topic", state: "output-available", output: { error: "nope" } },
      ]),
    ).toBeNull();
  });
});

describe("findMasteryUpdates", () => {
  it("extracts successful update_mastery calls", () => {
    expect(
      findMasteryUpdates([
        {
          type: "tool-update_mastery",
          state: "output-available",
          input: { topic_id: "chain-rule", score: 60, rationale: "Getting there" },
          output: { ok: true, topic_id: "chain-rule", title: "Chain rule", score: 60 },
        },
        {
          type: "tool-update_mastery",
          state: "output-available",
          output: { error: "This thread is scoped to …" },
        },
      ]),
    ).toEqual([{ topicId: "chain-rule", title: "Chain rule", score: 60, rationale: "Getting there" }]);
  });
});
