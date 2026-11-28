import {
  convertToModelMessages,
  stepCountIs,
  streamText,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  PROVIDER_CATALOG,
  resolveModel,
  type ProviderId,
} from "@/lib/ai/providers";
import { buildTutorTools } from "@/lib/ai/tools";
import { loadCurriculum } from "@/lib/curriculum/graph";
import {
  buildTutorSystemPrompt,
  type LearnerContext,
} from "@/lib/ai/tutor-system-prompt";
import { tutorInlinePyodideCapabilitySchema } from "@/lib/ai/tutor-inline-pyodide";
import { serializeStoredTutorMessage } from "@/lib/ai/tutor-stored-message";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RequestSchema = z.object({
  provider: z.enum(["openai", "anthropic", "google", "openrouter", "copilot"]),
  model: z.string(),
  apiKey: z.string().min(1),
  mode: z.enum(["onboarding", "diagnostic", "teach"]).default("teach"),
  topicId: z.string().nullable().optional(),
  sessionId: z.string().uuid().optional(),
  // useChat (v6) sends UIMessage[] with `parts: [{type: 'text', text}, ...]`.
  // We accept it as `unknown[]` and cast — Zod schema for UIMessage is
  // verbose and adds little value vs the type narrowing convertToModelMessages
  // already performs.
  messages: z.array(z.unknown()),
  capability: tutorInlinePyodideCapabilitySchema.default({
    inlinePyodideAllowed: false,
    staticProjectRuntime: null,
  }),
});

export async function POST(req: Request) {
  try {
    return await handle(req);
  } catch (err) {
    console.error("[tutor] unhandled", err);
    return Response.json(
      { error: (err as Error).message ?? "Tutor request failed." },
      { status: 500 },
    );
  }
}

async function handle(req: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: z.treeifyError(parsed.error) }, { status: 400 });
  }
  const { provider, model, apiKey, messages, mode, topicId, sessionId, capability } =
    parsed.data;
  const uiMessages = messages as UIMessage[];

  if (provider === "copilot") {
    const owner = process.env.OWNER_EMAIL;
    if (!owner || user.email !== owner) {
      return Response.json(
        { error: "Copilot is restricted to the project owner." },
        { status: 403 },
      );
    }
  }

  // Copilot's model list is fetched live from api.githubcopilot.com/models,
  // so we trust the client's choice; for other providers we validate against
  // the editable PROVIDER_CATALOG to catch typos.
  if (provider !== "copilot" && provider !== "openrouter") {
    const knownModels = PROVIDER_CATALOG[provider as ProviderId].models.map(
      (m) => m.id,
    );
    if (!knownModels.includes(model)) {
      return Response.json(
        { error: `Unknown model "${model}" for provider "${provider}"` },
        { status: 400 },
      );
    }
  }

  const [{ data: onboardingRow }, { data: masteryRows }] = await Promise.all([
    supabase
      .from("onboarding_responses")
      .select("goals, time_per_week_min, prior_knowledge, learning_style, pain_points")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("topic_mastery")
      .select("topic_id, score, notes")
      .eq("user_id", user.id),
  ]);

  // Only a real curriculum topic scopes the thread (teach mode).
  const currentTopicId =
    mode === "teach" && topicId && loadCurriculum().byId.has(topicId) ? topicId : null;

  // Gap since the tutor last replied in this thread (ignores failed attempts
  // that stored only a user message), so a returning learner gets a recap.
  let daysSinceLastReply: number | null = null;
  if (currentTopicId && sessionId) {
    const { data: lastReply } = await supabase
      .from("tutor_messages")
      .select("created_at")
      .eq("session_id", sessionId)
      .eq("role", "assistant")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastReply?.created_at) {
      daysSinceLastReply = Math.floor(
        (Date.now() - new Date(lastReply.created_at).getTime()) / 86_400_000,
      );
    }
  }

  const learner: LearnerContext = {
    displayName: user.user_metadata?.name ?? null,
    onboarding: onboardingRow
      ? {
          goals: onboardingRow.goals as string[] | undefined,
          timePerWeekMin: onboardingRow.time_per_week_min as number | null,
          priorKnowledge: onboardingRow.prior_knowledge as Record<string, unknown>,
          learningStyle: onboardingRow.learning_style as string | null,
          painPoints: onboardingRow.pain_points as string[] | undefined,
        }
      : null,
    mastery: (masteryRows ?? []).map((r) => ({
      topicId: r.topic_id,
      score: r.score,
      notes: r.notes,
    })),
    currentTopicId,
    mode,
    daysSinceLastReply,
    uiCapabilities: capability,
  };

  const system = buildTutorSystemPrompt(learner);
  const languageModel = await resolveModel({ provider, model, apiKey });
  const resolvedSessionId = sessionId ?? null;
  const tools = buildTutorTools({
    supabase,
    userId: user.id,
    uiCapabilities: capability,
    currentTopicId,
    sessionId: resolvedSessionId,
  });

  if (resolvedSessionId) {
    await supabase.from("tutor_sessions").upsert(
      {
        id: resolvedSessionId,
        user_id: user.id,
        topic_id: topicId ?? null,
      },
      { onConflict: "id", ignoreDuplicates: true },
    );
  }

  const lastUser = [...uiMessages].reverse().find((m) => m.role === "user");

  const modelMessages = await convertToModelMessages(uiMessages);

  const result = streamText({
    model: languageModel,
    system,
    messages: modelMessages,
    tools,
    stopWhen: stepCountIs(5),
    onError({ error }) {
      console.error("[tutor] streamText error", error);
    },
  });

  // Forward backend errors through the UI message stream so the client
  // shows a real message instead of disconnecting silently.
  return result.toUIMessageStreamResponse({
    async onFinish({ responseMessage, isAborted }) {
      if (!resolvedSessionId || isAborted) return;
      try {
        const inserts: Array<{
          session_id: string;
          role: "user" | "assistant";
          content: string;
          provider?: string;
          model?: string;
        }> = [];
        if (lastUser) {
          inserts.push({
            session_id: resolvedSessionId,
            role: "user",
            content: serializeStoredTutorMessage(lastUser.parts),
          });
        }

        if (responseMessage.parts.length > 0) {
          inserts.push({
            session_id: resolvedSessionId,
            role: "assistant",
            content: serializeStoredTutorMessage(responseMessage.parts),
            provider,
            model,
          });
        }

        if (inserts.length > 0) {
          await supabase.from("tutor_messages").insert(inserts);
        }
      } catch (err) {
        console.error("[tutor] failed to persist messages", err);
      }
    },
    onError(error) {
      const e = error as Error;
      return e?.message ?? "Tutor request failed.";
    },
  });
}
