import type { UIMessage } from "ai";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deserializeStoredTutorMessage } from "@/lib/ai/tutor-stored-message";

export const runtime = "nodejs";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const [profile, onboarding, mastery, assessments, sessions] = await Promise.all([
    supabase.from("profiles").select("*").eq("user_id", user.id).maybeSingle(),
    supabase
      .from("onboarding_responses")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("topic_mastery").select("*").eq("user_id", user.id),
    supabase.from("assessments").select("*").eq("user_id", user.id),
    supabase
      .from("tutor_sessions")
      .select("id, topic_id, started_at, ended_at")
      .eq("user_id", user.id),
  ]);

  const sessionIds = (sessions.data ?? []).map((s) => s.id);
  let messages: Array<{
    session_id: string;
    role: string;
    plaintext: string;
    parts: UIMessage["parts"];
    provider: string | null;
    model: string | null;
    created_at: string;
  }> = [];

  if (sessionIds.length > 0) {
    const { data: rows } = await supabase
      .from("tutor_messages")
      .select(
        "session_id, role, content, provider, model, created_at",
      )
      .in("session_id", sessionIds)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });
    messages = (rows ?? []).map((m) => {
      const { plaintext, parts } = deserializeStoredTutorMessage(m.content ?? "");
      return {
        session_id: m.session_id,
        role: m.role,
        plaintext,
        parts,
        provider: m.provider,
        model: m.model,
        created_at: m.created_at,
      };
    });
  }

  const payload = {
    exported_at: new Date().toISOString(),
    user: {
      id: user.id,
      email: user.email,
    },
    profile: profile.data,
    onboarding: onboarding.data,
    topic_mastery: mastery.data ?? [],
    assessments: assessments.data ?? [],
    tutor_sessions: sessions.data ?? [],
    tutor_messages: messages,
  };

  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="backprop-export-${user.id}.json"`,
    },
  });
}
