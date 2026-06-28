import { listOpenRouterModels } from "@/lib/ai/openrouter";

export const runtime = "nodejs";

export async function GET() {
  try {
    const models = await listOpenRouterModels();
    return Response.json({ models });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
