import { loadCorsSafeImage } from "@/lib/booth-composite";
import type { OverlayPhotoSlot } from "@/lib/event-settings-types";

const MAX_SCAN_DIMENSION = 360;
const ALPHA_TRANSPARENT_THRESHOLD = 140;
const MIN_SLOT_AREA_RATIO = 0.015; // >= 1.5% of total canvas area
const MIN_SLOT_SPAN_RATIO = 0.05; // >= 5% of canvas width & height

/**
 * Parses dimension string such as "1205x1795 px" into numeric width & height.
 */
export function parseOverlayDimensions(
  dimensions?: string,
  fallbackW = 1205,
  fallbackH = 1795
): { width: number; height: number } {
  if (dimensions) {
    const match = dimensions.match(/(\d{2,5})\s*[x×]\s*(\d{2,5})/i);
    if (match) {
      const w = Number(match[1]);
      const h = Number(match[2]);
      if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
        return { width: w, height: h };
      }
    }
  }
  return { width: fallbackW, height: fallbackH };
}

/**
 * Computes the true display aspect ratio (width / height) of a slot in pixels.
 */
export function getSlotAspectRatio(
  slot: OverlayPhotoSlot,
  canvasWidth = 1205,
  canvasHeight = 1795
): number {
  const safeW = Math.max(1, canvasWidth);
  const safeH = Math.max(1, canvasHeight);
  const pxW = (slot.width / 100) * safeW;
  const pxH = (slot.height / 100) * safeH;
  return pxW / Math.max(1, pxH);
}

/**
 * Returns a concise human-readable aspect ratio label for a slot (e.g. "1:1", "3:4", "16:9").
 */
export function formatSlotAspectLabel(aspectRatio: number): string {
  if (!Number.isFinite(aspectRatio) || aspectRatio <= 0) return "4:3";
  const presets: Array<{ ratio: number; label: string }> = [
    { ratio: 1, label: "1:1" },
    { ratio: 3 / 4, label: "3:4" },
    { ratio: 4 / 3, label: "4:3" },
    { ratio: 2 / 3, label: "2:3" },
    { ratio: 3 / 2, label: "3:2" },
    { ratio: 9 / 16, label: "9:16" },
    { ratio: 16 / 9, label: "16:9" },
    { ratio: 4 / 5, label: "4:5" },
    { ratio: 5 / 4, label: "5:4" },
  ];

  let best = presets[0];
  let minDiff = Math.abs(aspectRatio - best.ratio);
  for (const preset of presets) {
    const diff = Math.abs(aspectRatio - preset.ratio);
    if (diff < minDiff) {
      minDiff = diff;
      best = preset;
    }
  }
  if (minDiff <= 0.08) {
    return best.label;
  }
  return `${aspectRatio.toFixed(2)}:1`;
}

/**
 * Detects transparent photo holes inside a PNG overlay image using alpha-channel
 * connected-component analysis, returning normalized percentage slots ordered
 * top-to-bottom, left-to-right.
 */
export async function detectOverlayPhotoSlots(params: {
  imageUrl: string;
  eventCode?: string;
}): Promise<{
  slots: OverlayPhotoSlot[];
  naturalWidth: number;
  naturalHeight: number;
}> {
  const { imageUrl, eventCode = "" } = params;
  if (!imageUrl || typeof document === "undefined") {
    return { slots: [], naturalWidth: 0, naturalHeight: 0 };
  }

  const img = await loadCorsSafeImage(eventCode, imageUrl);
  const natW = Math.max(1, img.naturalWidth || img.width);
  const natH = Math.max(1, img.naturalHeight || img.height);

  const scale = Math.min(1, MAX_SCAN_DIMENSION / Math.max(natW, natH));
  const scanW = Math.max(8, Math.round(natW * scale));
  const scanH = Math.max(8, Math.round(natH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = scanW;
  canvas.height = scanH;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return { slots: [], naturalWidth: natW, naturalHeight: natH };
  }

  ctx.clearRect(0, 0, scanW, scanH);
  ctx.drawImage(img, 0, 0, scanW, scanH);

  const imgData = ctx.getImageData(0, 0, scanW, scanH).data;
  const totalPixels = scanW * scanH;
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);

  interface RawBox {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    area: number;
  }

  const boxes: RawBox[] = [];

  for (let startIdx = 0; startIdx < totalPixels; startIdx++) {
    if (visited[startIdx]) continue;
    const alpha = imgData[startIdx * 4 + 3];
    if (alpha >= ALPHA_TRANSPARENT_THRESHOLD) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;
    visited[startIdx] = 1;

    let minX = scanW;
    let maxX = 0;
    let minY = scanH;
    let maxY = 0;
    let area = 0;

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % scanW;
      const y = (idx - x) / scanW;

      area++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      // 4-connected neighbors
      if (x > 0) {
        const left = idx - 1;
        if (!visited[left] && imgData[left * 4 + 3] < ALPHA_TRANSPARENT_THRESHOLD) {
          visited[left] = 1;
          queue[tail++] = left;
        }
      }
      if (x + 1 < scanW) {
        const right = idx + 1;
        if (!visited[right] && imgData[right * 4 + 3] < ALPHA_TRANSPARENT_THRESHOLD) {
          visited[right] = 1;
          queue[tail++] = right;
        }
      }
      if (y > 0) {
        const up = idx - scanW;
        if (!visited[up] && imgData[up * 4 + 3] < ALPHA_TRANSPARENT_THRESHOLD) {
          visited[up] = 1;
          queue[tail++] = up;
        }
      }
      if (y + 1 < scanH) {
        const down = idx + scanW;
        if (!visited[down] && imgData[down * 4 + 3] < ALPHA_TRANSPARENT_THRESHOLD) {
          visited[down] = 1;
          queue[tail++] = down;
        }
      }
    }

    const boxW = maxX - minX + 1;
    const boxH = maxY - minY + 1;
    const areaRatio = area / totalPixels;
    const wRatio = boxW / scanW;
    const hRatio = boxH / scanH;
    const fillRatio = area / Math.max(1, boxW * boxH);

    // Filter out tiny transparent decorations & hollow outer canvas margins
    if (areaRatio < MIN_SLOT_AREA_RATIO) continue;
    if (wRatio < MIN_SLOT_SPAN_RATIO || hRatio < MIN_SLOT_SPAN_RATIO) continue;
    if (wRatio > 0.94 && hRatio > 0.94 && fillRatio < 0.35) continue;
    if (fillRatio < 0.3) continue;

    boxes.push({ minX, minY, maxX, maxY, area });
  }

  if (boxes.length === 0) {
    return { slots: [], naturalWidth: natW, naturalHeight: natH };
  }

  // Convert to percentage coordinates with subtle bleed so photos tuck cleanly behind PNG edges
  const bleedPct = 0.35;
  const rawSlots = boxes.map((box) => {
    const rawX = (box.minX / scanW) * 100;
    const rawY = (box.minY / scanH) * 100;
    const rawW = ((box.maxX - box.minX + 1) / scanW) * 100;
    const rawH = ((box.maxY - box.minY + 1) / scanH) * 100;

    const x = Math.max(0, rawX - bleedPct);
    const y = Math.max(0, rawY - bleedPct);
    const maxRight = Math.min(100, rawX + rawW + bleedPct);
    const maxBottom = Math.min(100, rawY + rawH + bleedPct);

    return {
      x: Number(x.toFixed(3)),
      y: Number(y.toFixed(3)),
      width: Number(Math.max(1, maxRight - x).toFixed(3)),
      height: Number(Math.max(1, maxBottom - y).toFixed(3)),
      centerY: y + (maxBottom - y) / 2,
      centerX: x + (maxRight - x) / 2,
    };
  });

  // Sort naturally top-to-bottom (row-grouped within 8% vertical tolerance), then left-to-right
  rawSlots.sort((a, b) => {
    if (Math.abs(a.centerY - b.centerY) > 8) {
      return a.centerY - b.centerY;
    }
    return a.centerX - b.centerX;
  });

  const slots: OverlayPhotoSlot[] = rawSlots.map((item, idx) => ({
    slotIndex: idx + 1,
    x: item.x,
    y: item.y,
    width: item.width,
    height: item.height,
  }));

  return { slots, naturalWidth: natW, naturalHeight: natH };
}
