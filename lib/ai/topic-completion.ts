// Client-safe shared types for the `complete_topic` tutor tool (tools.ts
// itself pulls in node:fs via the curriculum loader).

export const COMPLETE_TOPIC_TOOL_NAME = "complete_topic";
export const COMPLETE_TOPIC_PART_TYPE = `tool-${COMPLETE_TOPIC_TOOL_NAME}` as const;
export const UPDATE_MASTERY_PART_TYPE = "tool-update_mastery" as const;

export type CompleteTopicOutput =
  | {
      ok: true;
      topic_id: string;
      title: string;
      score: number;
      summary: string;
      next: Array<{ id: string; title: string; summary: string }>;
    }
  | { error: string };

type AnyPart = { type: string; state?: string; output?: unknown; input?: unknown };

/** Returns the successful completion payload in a message's parts, if any. */
export function findTopicCompletion(
  parts: ReadonlyArray<AnyPart>,
): Extract<CompleteTopicOutput, { ok: true }> | null {
  for (const p of parts) {
    if (p.type !== COMPLETE_TOPIC_PART_TYPE || p.state !== "output-available") continue;
    const out = p.output as CompleteTopicOutput | undefined;
    if (out && "ok" in out && out.ok) return out;
  }
  return null;
}

export type MasteryUpdate = {
  topicId: string;
  title: string;
  score: number;
  rationale: string;
};

/** Successful update_mastery calls in a message, for inline progress chips. */
export function findMasteryUpdates(parts: ReadonlyArray<AnyPart>): MasteryUpdate[] {
  const out: MasteryUpdate[] = [];
  for (const p of parts) {
    if (p.type !== UPDATE_MASTERY_PART_TYPE || p.state !== "output-available") continue;
    const result = p.output as
      | { ok?: boolean; topic_id?: string; title?: string; score?: number }
      | undefined;
    const input = p.input as { rationale?: string } | undefined;
    if (result?.ok && result.topic_id && typeof result.score === "number") {
      out.push({
        topicId: result.topic_id,
        title: result.title ?? result.topic_id,
        score: result.score,
        rationale: input?.rationale ?? "",
      });
    }
  }
  return out;
}
