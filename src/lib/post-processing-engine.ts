import type {
  PostProcessingFilterPreset,
  PostProcessingNodeSettings,
} from "@/lib/interactive-flow-types";

/**
 * Builds a CSS filter preview string for live preview / camera countdown preview.
 */
export function buildPostProcessingPreviewFilterCss(
  settings: PostProcessingNodeSettings
): string {
  const parts: string[] = [];

  if (settings.beautyEnabled) {
    const brightnessPct = 100 + Math.round(settings.beautyBrightness * 0.22);
    const contrastPct = 100 + Math.round(settings.beautySharpness * 0.14);
    const saturatePct = 100 + Math.round(settings.beautySmoothness * 0.08);
    parts.push(
      `brightness(${brightnessPct}%) contrast(${contrastPct}%) saturate(${saturatePct}%)`
    );
  }

  if (settings.filtersEnabled) {
    if (settings.activeFilter === "Warm Vintage") {
      parts.push("sepia(28%) saturate(118%) contrast(108%) brightness(102%)");
    } else if (settings.activeFilter === "B&W Classic") {
      parts.push("grayscale(100%) contrast(125%) brightness(103%)");
    } else if (settings.activeFilter === "Cyber Glow") {
      parts.push("saturate(155%) contrast(116%) hue-rotate(-12deg)");
    }
  }

  if (settings.postProcEnabled && parts.length === 0) {
    parts.push("contrast(106%) saturate(108%)");
  }

  return parts.length > 0 ? parts.join(" ") : "none";
}

function loadImageForCanvas(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gagal memuat gambar untuk post-processing."));
    img.src = src;
  });
}

function applyPresetOverlayTint(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  preset: PostProcessingFilterPreset
) {
  if (preset === "Warm Vintage") {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      width * 0.15,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    grad.addColorStop(0, "rgba(255, 214, 153, 0.08)");
    grad.addColorStop(1, "rgba(120, 53, 15, 0.22)");
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }

  if (preset === "Cyber Glow") {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, "rgba(168, 85, 247, 0.20)");
    grad.addColorStop(0.5, "rgba(236, 72, 153, 0.08)");
    grad.addColorStop(1, "rgba(6, 182, 212, 0.22)");
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

/**
 * Executes automatic webapp post-processing (Beauty Filter + Preset LUT + Auto Tone Polish)
 * on a single image URL and returns a PNG data URL.
 */
export async function processImageWithPostProcessing(
  sourceUrl: string,
  settings: PostProcessingNodeSettings
): Promise<string> {
  if (
    !sourceUrl ||
    (!settings.beautyEnabled && !settings.filtersEnabled && !settings.postProcEnabled)
  ) {
    return sourceUrl;
  }

  try {
    const img = await loadImageForCanvas(sourceUrl);
    const width = img.naturalWidth || img.width || 1080;
    const height = img.naturalHeight || img.height || 1620;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return sourceUrl;

    // 1. Base pass with Beauty tonal adjustments + Filter LUT CSS pass
    const filterCss = buildPostProcessingPreviewFilterCss(settings);
    ctx.save();
    ctx.filter = filterCss;
    ctx.drawImage(img, 0, 0, width, height);
    ctx.restore();

    // 2. Skin-smoothing / soft-glow pass when Beauty Filter is enabled
    if (settings.beautyEnabled && settings.beautySmoothness > 0) {
      const blurCanvas = document.createElement("canvas");
      blurCanvas.width = width;
      blurCanvas.height = height;
      const bCtx = blurCanvas.getContext("2d");
      if (bCtx) {
        const blurPx = Math.max(1.5, (settings.beautySmoothness / 100) * 6.5);
        bCtx.filter = `${filterCss !== "none" ? `${filterCss} ` : ""}blur(${blurPx.toFixed(1)}px)`;
        bCtx.drawImage(img, 0, 0, width, height);

        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = Math.min(0.28, (settings.beautySmoothness / 100) * 0.25);
        ctx.drawImage(blurCanvas, 0, 0, width, height);

        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = Math.min(0.32, (settings.beautySmoothness / 100) * 0.28);
        ctx.drawImage(blurCanvas, 0, 0, width, height);
        ctx.restore();
      }
    }

    // 3. Preset color grading overlay (Warm Vintage / Cyber Glow)
    if (settings.filtersEnabled) {
      applyPresetOverlayTint(ctx, width, height, settings.activeFilter);
    }

    // 4. Webapp Auto-Edit / Droplet finish polish (subtle clarity & vignette framing)
    if (settings.postProcEnabled) {
      const vignette = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.35,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.75
      );
      vignette.addColorStop(0, "rgba(0,0,0,0)");
      vignette.addColorStop(1, "rgba(0,0,0,0.16)");
      ctx.save();
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    return canvas.toDataURL("image/png");
  } catch (err) {
    console.warn("Post-processing fallback to source image:", err);
    return sourceUrl;
  }
}

/**
 * Fires optional trigger webhook URL asynchronously (non-blocking) when configured.
 */
export function notifyPostProcessingTriggerWebhook(
  settings: PostProcessingNodeSettings,
  eventCode: string
): void {
  const rawUrl = settings.triggerUrl.trim();
  if (!rawUrl) return;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return;
    parsed.searchParams.set("event_type", "post_processing");
    parsed.searchParams.set("event_code", eventCode);
    if (settings.filtersEnabled) {
      parsed.searchParams.set("filter", settings.activeFilter);
    }
    void fetch(parsed.toString(), { method: "GET", mode: "no-cors" }).catch(() => {});
  } catch {
    // Ignore malformed optional webhook URL
  }
}
