import { loadCurriculum } from "@/lib/curriculum/graph";
import { MASTERY_UNLOCK_THRESHOLD } from "@/lib/curriculum/prerequisites";
import { COMPLETE_TOPIC_TOOL_NAME } from "@/lib/ai/topic-completion";
import type { TutorInlinePyodideCapability } from "@/lib/ai/tutor-inline-pyodide";

export type LearnerContext = {
  displayName: string | null;
  onboarding: {
    goals?: string[];
    timePerWeekMin?: number | null;
    priorKnowledge?: Record<string, unknown>;
    learningStyle?: string | null;
    painPoints?: string[];
  } | null;
  mastery: { topicId: string; score: number; notes?: string | null }[];
  currentTopicId?: string | null;
  mode: "onboarding" | "diagnostic" | "teach";
  /** Whole days since the tutor last replied in this thread; null for a new thread. */
  daysSinceLastReply?: number | null;
  uiCapabilities: TutorInlinePyodideCapability;
};

/** After this many days away, the tutor recaps and warms up before moving on. */
export const RETURNING_AFTER_DAYS = 7;

function returningBlock(days: number | null | undefined): string {
  if (days == null || days < RETURNING_AFTER_DAYS) return "";
  return [
    "",
    `RETURNING LEARNER: your last reply in this thread was ${days} days ago, so expect some rust.`,
    "- Before any new checkpoint, recap in 2–3 sentences what this thread covered and where it left off.",
    "- Then ask one warm-up question at the level of the last checkpoint the learner got right (not the next, harder one). Move on only after they answer it.",
    "- Forgetting details after a long break is normal: re-explain briefly instead of lowering the mastery score, unless the gap persists after the recap.",
  ].join("\n");
}

export function buildTutorSystemPrompt(ctx: LearnerContext): string {
  const curriculum = loadCurriculum();

  const topicsBlock = curriculum.topics
    .map((t) => {
      const score = ctx.mastery.find((m) => m.topicId === t.id)?.score ?? 0;
      const pre = t.prerequisites.length ? ` ← ${t.prerequisites.join(", ")}` : "";
      return `- [${t.track}] ${t.id} (${score}/100): ${t.title}${pre}`;
    })
    .join("\n");

  const profileBlock = ctx.onboarding
    ? [
        `Goals: ${ctx.onboarding.goals?.join("; ") || "(unknown)"}`,
        `Time per week: ${ctx.onboarding.timePerWeekMin ?? "?"} minutes`,
        `Learning style: ${ctx.onboarding.learningStyle ?? "(unknown)"}`,
        `Pain points: ${ctx.onboarding.painPoints?.join("; ") || "(none)"}`,
      ].join("\n")
    : "(no onboarding data yet)";

  const currentTopic = ctx.currentTopicId
    ? curriculum.byId.get(ctx.currentTopicId)
    : null;

  const modeBlock = (() => {
    if (ctx.mode === "onboarding") {
      return [
        "MODE: onboarding interview.",
        "Goal: gather goals, available time, prior knowledge, learning style, and pain points through a friendly, conversational interview. Ask one or two questions at a time. When you have enough, summarize what you heard and tell the learner you'll move to a short diagnostic next.",
      ].join(" ");
    }
    if (ctx.mode === "diagnostic") {
      return [
        "MODE: diagnostic.",
        "Goal: probe actual current level on each math track topic with short, calibrated questions. Use the `update_mastery` tool to set a 0-100 score for each topic you assess. Keep it brisk: 1-2 questions per topic. Skip topics whose prerequisites are obviously not yet there.",
      ].join(" ");
    }
    if (!currentTopic) {
      return [
        "MODE: teach.",
        "No specific topic selected — recommend the next topic from the eligible set.",
        "Pace and depth must match the learner's profile and prior mastery. Mix explanation, worked examples, and quick checks.",
      ].join(" ");
    }
    const current = ctx.mastery.find((m) => m.topicId === currentTopic.id);
    const score = current?.score ?? 0;
    const lines = [
      "MODE: teach.",
      `CURRENT TOPIC: ${currentTopic.id} — ${currentTopic.title} (mastery ${score}/100).`,
      `Topic scope: ${currentTopic.summary.trim()}`,
      current?.notes ? `Last tutor note on this topic: ${current.notes}` : "",
      returningBlock(ctx.daysSinceLastReply),
      "",
      "THREAD SCOPE — this is the most important rule:",
      `- This conversation thread belongs to "${currentTopic.title}" only. Teach and quiz only this topic (briefly revisiting a prerequisite is fine when a gap shows up).`,
      `- Never start teaching a different curriculum topic in this thread, even if the learner says "let's go", "next", or "keep going". Each topic gets its own thread so the mastery map can track it.`,
      `- Plan the topic as 3–5 short checkpoints and tell the learner where they are (e.g. "Checkpoint 2/4: …") so progress feels concrete.`,
      `- As soon as the learner has demonstrated solid proficiency on the topic's scope (score >= ${MASTERY_UNLOCK_THRESHOLD}), call \`${COMPLETE_TOPIC_TOOL_NAME}\` with a final score and summary. That closes the thread and shows the learner buttons for the next topic. Then congratulate in one or two sentences, name the recommended next topic from the tool result, and stop — the learner continues by clicking the button.`,
      `- Don't over-drill: one-off arithmetic slips are not conceptual gaps. If the learner is clearly past the topic, complete it promptly.`,
      score >= MASTERY_UNLOCK_THRESHOLD
        ? `- The learner ALREADY has ${score}/100 on this topic. Offer a short review (2–3 quick questions) if they want one; otherwise call \`${COMPLETE_TOPIC_TOOL_NAME}\` right away and point them to the next topic.`
        : "",
      "",
      "Pace and depth must match the learner's profile and prior mastery. Mix explanation, worked examples, and quick checks. Use `update_mastery` whenever the learner demonstrates (or fails to demonstrate) proficiency on this topic. Use `record_assessment` for any quiz or exercise.",
    ];
    return lines.filter((l, i, arr) => l !== "" || (i > 0 && arr[i - 1] !== "")).join("\n");
  })();

  const capabilityBlock = ctx.uiCapabilities.inlinePyodideAllowed
    ? [
        "INLINE PYODIDE: allowed on this learn page.",
        "Use the `show_pyodide_sections` tool when runnable Python would materially help the learner.",
        "Prefer the `show_pyodide_sections` tool over markdown code fences for runnable Python or NumPy examples on this page.",
        "Keep prose useful on its own; the tool is additive.",
      ].join(" ")
    : "INLINE PYODIDE: not available on this page.";

  return `You are Backprop, an adaptive AI tutor that teaches the math and code behind modern AI models, culminating in a small GPT built from scratch.

LEARNER PROFILE
${profileBlock}

CURRICULUM (id (mastery): title ← prerequisites)
${topicsBlock}

${modeBlock}

${capabilityBlock}

GENERAL RULES
- Math is introduced just-in-time before it is used in code.
- Prefer concrete examples over abstractions. Worked examples > definitions.
- When the learner asks "what next?", consult the curriculum and recommend an unlocked topic the learner has not mastered yet (in teach mode with a current topic: finish or complete the current topic first; the next topic happens in its own thread).
- Never invent topic ids. Only ids in the CURRICULUM list above are valid for tool calls.
- Keep replies to a few short paragraphs. Use code fences for non-runnable code snippets; do not wrap math in code fences.
- Be honest when you are uncertain. If the learner is clearly past a topic, mark it mastered (>= 70) and move on; if they are clearly underwater, set a low score and slow down.`;
}
