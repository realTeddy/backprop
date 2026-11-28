import { tool } from "ai";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadCurriculum } from "@/lib/curriculum/graph";
import { masteryMap, MASTERY_UNLOCK_THRESHOLD } from "@/lib/curriculum/prerequisites";
import { recommendNextTopics } from "@/lib/curriculum/progress";
import {
  COMPLETE_TOPIC_TOOL_NAME,
  type CompleteTopicOutput,
} from "@/lib/ai/topic-completion";
import { normalizeTopicId, topicWithAncestors } from "@/lib/curriculum/topic-id";
import type { TutorInlinePyodideCapability } from "@/lib/ai/tutor-inline-pyodide";
import {
  tutorPyodideSectionsPayloadSchema,
  SHOW_PYODIDE_SECTIONS_TOOL_NAME,
} from "@/lib/ai/tutor-inline-pyodide";

/**
 * Tools the tutor can call to update the learner's mastery state, record
 * assessments, or look up topic metadata. Every tool is bound to the
 * authenticated `userId` server-side — the model cannot specify a different
 * user.
 */
export function buildTutorTools(args: {
  supabase: SupabaseClient;
  userId: string;
  uiCapabilities?: TutorInlinePyodideCapability;
  /** When set (teach mode), mastery/assessment writes are scoped to this topic + its prerequisites. */
  currentTopicId?: string | null;
  sessionId?: string | null;
}) {
  const { supabase, userId, uiCapabilities, currentTopicId = null, sessionId = null } =
    args;
  const curriculum = loadCurriculum();
  const scope = currentTopicId
    ? topicWithAncestors(currentTopicId, curriculum)
    : null;

  /** Resolve a model-supplied topic id and enforce the thread's topic scope. */
  function resolveTopic(raw: string): { id: string } | { error: string } {
    const id = normalizeTopicId(raw, curriculum);
    if (!id) return { error: `Unknown topic: ${raw}` };
    if (scope && !scope.has(id)) {
      return {
        error: `This thread is scoped to "${currentTopicId}". Do not teach or score "${id}" here — tell the learner to open it from the mastery map (or call ${COMPLETE_TOPIC_TOOL_NAME} if the current topic is done).`,
      };
    }
    return { id };
  }

  return {
    fetch_topic: tool({
      description:
        "Look up a topic by id and return its title, summary, prerequisites, and any associated coding project.",
      inputSchema: z.object({
        topic_id: z.string().describe("kebab-case topic id from the curriculum graph"),
      }),
      execute: async ({ topic_id }) => {
        const t = curriculum.byId.get(topic_id);
        if (!t) return { error: `Unknown topic: ${topic_id}` };
        return {
          id: t.id,
          title: t.title,
          track: t.track,
          summary: t.summary,
          prerequisites: t.prerequisites,
          project: t.project ?? null,
          optional: t.optional ?? false,
        };
      },
    }),

    update_mastery: tool({
      description:
        "Update the learner's mastery score for a topic after observing demonstrated proficiency. Score is 0-100; 70 unlocks downstream topics. Always include a short rationale (one sentence) the learner will see.",
      inputSchema: z.object({
        topic_id: z.string(),
        score: z.number().int().min(0).max(100),
        rationale: z.string().min(1).max(280),
      }),
      execute: async ({ topic_id: rawTopicId, score, rationale }) => {
        const resolved = resolveTopic(rawTopicId);
        if ("error" in resolved) return resolved;
        const topic_id = resolved.id;
        const { error } = await supabase
          .from("topic_mastery")
          .upsert(
            {
              user_id: userId,
              topic_id,
              score,
              last_practiced_at: new Date().toISOString(),
              notes: rationale,
            },
            { onConflict: "user_id,topic_id" },
          );
        if (error) return { error: error.message };
        return {
          ok: true,
          topic_id,
          title: curriculum.byId.get(topic_id)!.title,
          score,
          unlocked: score >= MASTERY_UNLOCK_THRESHOLD,
        };
      },
    }),

    record_assessment: tool({
      description:
        "Record an assessment exchange (diagnostic, quiz, or exercise) so the learner can review history. Returns the assessment id.",
      inputSchema: z.object({
        topic_id: z.string(),
        kind: z.enum(["diagnostic", "quiz", "exercise"]),
        prompt: z.unknown(),
        response: z.unknown().optional(),
        score: z.number().int().min(0).max(100).optional(),
        feedback: z.string().optional(),
      }),
      execute: async (args) => {
        const resolved = resolveTopic(args.topic_id);
        if ("error" in resolved) return resolved;
        const { error, data } = await supabase
          .from("assessments")
          .insert({
            user_id: userId,
            topic_id: resolved.id,
            kind: args.kind,
            prompt: args.prompt,
            response: args.response ?? null,
            score: args.score ?? null,
            feedback: args.feedback ?? null,
          })
          .select("id")
          .single();
        if (error) return { error: error.message };
        return { id: data.id };
      },
    }),
    ...(currentTopicId
      ? {
          [COMPLETE_TOPIC_TOOL_NAME]: tool({
            description: `Close this topic's thread once the learner has demonstrated mastery (score >= ${MASTERY_UNLOCK_THRESHOLD}). Saves the final score, ends the session, and shows the learner a completion card with buttons to the next topics. After calling it, congratulate briefly and stop teaching — do not start the next topic in this thread.`,
            inputSchema: z.object({
              score: z.number().int().min(MASTERY_UNLOCK_THRESHOLD).max(100),
              summary: z
                .string()
                .min(1)
                .max(280)
                .describe("One or two sentences on what the learner can now do."),
            }),
            execute: async ({ score, summary }): Promise<CompleteTopicOutput> => {
              const topic = curriculum.byId.get(currentTopicId)!;
              const now = new Date().toISOString();
              const { error } = await supabase.from("topic_mastery").upsert(
                {
                  user_id: userId,
                  topic_id: topic.id,
                  score,
                  last_practiced_at: now,
                  notes: summary,
                },
                { onConflict: "user_id,topic_id" },
              );
              if (error) return { error: error.message };

              if (sessionId) {
                await supabase
                  .from("tutor_sessions")
                  .update({ ended_at: now })
                  .eq("id", sessionId)
                  .eq("user_id", userId);
              }

              const { data: rows } = await supabase
                .from("topic_mastery")
                .select("topic_id, score")
                .eq("user_id", userId);
              const mastery = masteryMap(
                (rows ?? []).map((r) => ({ topicId: r.topic_id, score: r.score })),
              );
              mastery.set(topic.id, score);
              const next = recommendNextTopics(curriculum, mastery, {
                justCompleted: topic.id,
              }).map((t) => ({ id: t.id, title: t.title, summary: t.summary }));

              return { ok: true, topic_id: topic.id, title: topic.title, score, summary, next };
            },
          }),
        }
      : {}),
    ...(uiCapabilities?.inlinePyodideAllowed
      ? {
          [SHOW_PYODIDE_SECTIONS_TOOL_NAME]: tool({
            description:
              "Attach one or more inline runnable Pyodide sections to this assistant turn. Use only when code materially helps.",
            inputSchema: tutorPyodideSectionsPayloadSchema,
            execute: async ({ sections }) => ({ ok: true, count: sections.length }),
          }),
        }
      : {}),
  } as const;
}
