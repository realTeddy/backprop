"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { loadCurriculum } from "@/lib/curriculum/graph";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Close any open tutor thread for a topic (used when it's already mastered). */
export async function closeTopicThread(formData: FormData) {
  const topicId = String(formData.get("topicId") ?? "");
  if (!loadCurriculum().byId.has(topicId)) return;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  await supabase
    .from("tutor_sessions")
    .update({ ended_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("topic_id", topicId)
    .is("ended_at", null);

  revalidatePath(`/learn/${topicId}`);
  revalidatePath("/dashboard");
  redirect(`/learn/${topicId}`);
}
