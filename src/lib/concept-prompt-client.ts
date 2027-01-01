export interface OptimizeConceptPromptParams {
  conceptName?: string;
  thumbnailUrl?: string;
  referenceImages?: string[];
  currentPrompt?: string;
}

export interface OptimizeConceptPromptResult {
  ok: boolean;
  prompt?: string;
  modelUsed?: string;
  analyzedImagesCount?: number;
  error?: string;
}

/**
 * Calls the Gemini Vision prompt optimizer endpoint to inspect concept images
 * and generate or refine detailed Indonesian prompt instructions.
 */
export async function requestOptimizeConceptPrompt(
  params: OptimizeConceptPromptParams
): Promise<OptimizeConceptPromptResult> {
  const res = await fetch("/api/concepts/optimize-prompt", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      conceptName: params.conceptName ?? "",
      thumbnailUrl: params.thumbnailUrl ?? "",
      referenceImages: Array.isArray(params.referenceImages)
        ? params.referenceImages.filter(Boolean).slice(0, 4)
        : [],
      currentPrompt: params.currentPrompt ?? "",
    }),
  });

  const data = (await res.json().catch(() => null)) as
    | OptimizeConceptPromptResult
    | null;

  if (!res.ok || !data?.ok || !data.prompt) {
    throw new Error(
      data?.error || "Gagal mengoptimalkan prompt konsep dengan AI."
    );
  }

  return data;
}
