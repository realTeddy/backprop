const MODELS_URL = "https://openrouter.ai/api/v1/models";

type OpenRouterModelInfo = {
  id: string;
  name: string;
  pricing?: { prompt?: string; completion?: string };
  context_length?: number;
  top_provider?: { is_moderated?: boolean };
  architecture?: { modality?: string; input_modalities?: string[] };
};

export type OpenRouterModel = { id: string; label: string };

export async function listOpenRouterModels(): Promise<OpenRouterModel[]> {
  const res = await fetch(MODELS_URL, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`OpenRouter /models failed: ${res.status}`);
  }
  const json = (await res.json()) as { data?: OpenRouterModelInfo[] };
  const data = json.data ?? [];

  return data
    .filter((m) => {
      const modality = m.architecture?.modality ?? "";
      return modality === "text->text" || modality === "text+image->text";
    })
    .map((m) => ({ id: m.id, label: m.name || m.id }));
}
