import { readFile } from "node:fs/promises";
import path from "node:path";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PROVIDER_CATALOG, resolveModel, type ProviderId } from "@/lib/ai/providers";
import { getLessonById } from "@/lib/lessons/registry";
import { LESSON_SOURCE } from "@/lib/lessons/content";
import { splitLessonSteps } from "@/lib/lessons/source";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RequestSchema = z.object({
  provider: z.enum(["openai", "anthropic", "google", "openrouter", "copilot"]),
  model: z.string(),
  apiKey: z.string().min(1),
  lessonId: z.string(),
  step: z.number().int().min(0),
  messages: z.array(z.unknown()),
});

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const parsed = RequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const { provider, model, apiKey, lessonId, step, messages } = parsed.data;

  if (provider === "copilot" && user.email !== process.env.OWNER_EMAIL) {
    return Response.json({ error: "Copilot is restricted to the project owner." }, { status: 403 });
  }
  if (provider !== "copilot" && provider !== "openrouter") {
    const known = PROVIDER_CATALOG[provider as ProviderId].models.map((m) => m.id);
    if (!known.includes(model)) {
      return Response.json({ error: `Unknown model "${model}" for provider "${provider}"` }, { status: 400 });
    }
  }

  const lesson = getLessonById(lessonId);
  const sourcePath = LESSON_SOURCE[lessonId];
  if (!lesson || !sourcePath) return Response.json({ error: "Unknown lesson" }, { status: 404 });

  const source = await readFile(path.join(process.cwd(), sourcePath), "utf8");
  const steps = splitLessonSteps(source);
  const current = steps[Math.min(step, steps.length - 1)];
  const outline = steps.map((s, i) => `${i + 1}. ${s.title ?? "(untitled)"}`).join("\n");

  const uiMessages = messages as UIMessage[];
  const lastUser = [...uiMessages].reverse().find((m) => m.role === "user");
  const question = lastUser?.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text")
    .map((p) => p.text)
    .join("")
    .slice(0, 2000);
  if (question) {
    // Logged so lessons can be improved where learners get stuck.
    await supabase.from("lesson_events").insert({
      user_id: user.id,
      lesson_id: lesson.id,
      topic_id: lesson.topicId,
      step,
      kind: "help",
      payload: { question },
    });
  }

  const system = `You are a patient math tutor helping a learner who is working through an interactive lesson in Backprop, an app that teaches the math behind neural networks.

LESSON: "${lesson.title}"
Steps:
${outline}

The learner is on step ${step + 1}${current?.title ? ` ("${current.title}")` : ""}. Its source (MDX; <Exercise>/<Blank answer=…> are exercises, <Hint>/<Solution> are hidden until earned):
"""
${current?.body ?? ""}
"""

How to help:
- Answer the learner's question about this step. Be short and concrete: a few sentences, one small worked example if useful.
- Use LaTeX with $…$ for inline math and $$…$$ for display math.
- For exercise questions, don't give the final answer the first time. Point at the step they're missing, or check their working and say where it goes wrong. If they ask again for the answer, you may show it with the working.
- Stay on this lesson's material. If they ask about something later in the curriculum, give a one-line preview and bring them back.`;

  const languageModel = await resolveModel({ provider, model, apiKey });
  const result = streamText({
    model: languageModel,
    system,
    messages: await convertToModelMessages(uiMessages),
    onError({ error }) {
      console.error("[lesson-help] streamText error", error);
    },
  });
  return result.toUIMessageStreamResponse({
    onError(error) {
      return (error as Error)?.message ?? "Help request failed.";
    },
  });
}
