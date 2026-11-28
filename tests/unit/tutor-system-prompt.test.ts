import { describe, expect, it } from "vitest";
import { buildTutorSystemPrompt } from "@/lib/ai/tutor-system-prompt";

describe("buildTutorSystemPrompt", () => {
  it("tells the tutor when inline pyodide is allowed", () => {
    const prompt = buildTutorSystemPrompt({
      displayName: null,
      onboarding: null,
      mastery: [],
      currentTopicId: "vectors-basics",
      mode: "teach",
      uiCapabilities: {
        inlinePyodideAllowed: true,
        staticProjectRuntime: null,
      },
    });

    expect(prompt).toContain("INLINE PYODIDE: allowed on this learn page.");
    expect(prompt).toContain("Use the `show_pyodide_sections` tool");
  });

  it("allows inline pyodide alongside a static project runtime", () => {
    const prompt = buildTutorSystemPrompt({
      displayName: null,
      onboarding: null,
      mastery: [],
      currentTopicId: "numpy-fluency",
      mode: "teach",
      uiCapabilities: {
        inlinePyodideAllowed: true,
        staticProjectRuntime: "pyodide",
      },
    });

    expect(prompt).toContain("INLINE PYODIDE: allowed on this learn page.");
  });

  it("tells the tutor to prefer inline pyodide over markdown code fences for runnable python", () => {
    const prompt = buildTutorSystemPrompt({
      displayName: null,
      onboarding: null,
      mastery: [],
      currentTopicId: "vectors-basics",
      mode: "teach",
      uiCapabilities: {
        inlinePyodideAllowed: true,
        staticProjectRuntime: null,
      },
    });

    expect(prompt).toContain(
      "Prefer the `show_pyodide_sections` tool over markdown code fences for runnable Python or NumPy examples on this page.",
    );
  });

  it("tells the tutor when inline pyodide is not available", () => {
    const prompt = buildTutorSystemPrompt({
      displayName: null,
      onboarding: null,
      mastery: [],
      currentTopicId: "vectors-basics",
      mode: "teach",
      uiCapabilities: {
        inlinePyodideAllowed: false,
        staticProjectRuntime: null,
      },
    });

    expect(prompt).toContain("INLINE PYODIDE: not available on this page.");
  });
});

describe("buildTutorSystemPrompt thread scope", () => {
  const base = {
    displayName: null,
    onboarding: null,
    mode: "teach" as const,
    uiCapabilities: { inlinePyodideAllowed: true, staticProjectRuntime: null },
  };

  it("pins the thread to the current topic and tells the tutor to complete it", () => {
    const prompt = buildTutorSystemPrompt({
      ...base,
      mastery: [{ topicId: "chain-rule", score: 52, notes: "Forward-pass slip." }],
      currentTopicId: "chain-rule",
    });
    expect(prompt).toContain("CURRENT TOPIC: chain-rule");
    expect(prompt).toContain("mastery 52/100");
    expect(prompt).toContain("Never start teaching a different curriculum topic in this thread");
    expect(prompt).toContain("`complete_topic`");
    expect(prompt).toContain("Last tutor note on this topic: Forward-pass slip.");
    expect(prompt).not.toContain("ALREADY has");
  });

  it("tells the tutor to wrap up quickly when the topic is already mastered", () => {
    const prompt = buildTutorSystemPrompt({
      ...base,
      mastery: [{ topicId: "vectors-basics", score: 92 }],
      currentTopicId: "vectors-basics",
    });
    expect(prompt).toContain("The learner ALREADY has 92/100 on this topic");
  });
  it("asks for a recap and warm-up when the learner returns after a break", () => {
    const prompt = buildTutorSystemPrompt({
      ...base,
      mastery: [{ topicId: "chain-rule", score: 52 }],
      currentTopicId: "chain-rule",
      daysSinceLastReply: 99,
    });
    expect(prompt).toContain("RETURNING LEARNER: your last reply in this thread was 99 days ago");
    expect(prompt).toContain("warm-up question");
  });

  it("skips the recap for a recent or new thread", () => {
    for (const daysSinceLastReply of [null, 0, 6]) {
      const prompt = buildTutorSystemPrompt({
        ...base,
        mastery: [],
        currentTopicId: "chain-rule",
        daysSinceLastReply,
      });
      expect(prompt).not.toContain("RETURNING LEARNER");
    }
  });
});
