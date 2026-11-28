import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Keeps the Supabase project from being auto-paused for inactivity (free
 * tier pauses after ~7 days without database traffic). Hit daily by the
 * Vercel cron in `vercel.json`; any external scheduler can call it too.
 *
 * When CRON_SECRET is set (recommended), callers must send
 * `Authorization: Bearer <CRON_SECRET>` — Vercel Cron does this
 * automatically. The handler only runs a one-row read.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return Response.json({ ok: false, error: "Supabase is not configured" }, { status: 500 });
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const started = Date.now();
  // A real query (not just an auth/health call) so Postgres sees activity.
  const { count, error } = await supabase
    .from("profiles")
    .select("user_id", { count: "exact", head: true });

  if (error) {
    console.error("[keepalive] query failed", error);
    return Response.json({ ok: false, error: error.message }, { status: 502 });
  }

  return Response.json({
    ok: true,
    profiles: count ?? null,
    ms: Date.now() - started,
    at: new Date().toISOString(),
  });
}
