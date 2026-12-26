import type { EventOutputConfig, OverlayPhotoSlot } from "@/lib/event-settings-types";

export interface GalleryPhotoItem {
  id: string;
  sessionId: string;
  sessionCode: string;
  title: string;
  conceptId?: string | null;
  timestamp: string;
  createdAt: string;
  aiImage: string;
  originalImage: string | null;
  regenVariants: string[];
  featured?: boolean;
}

export interface GalleryPresignedUploadTarget {
  uploadUrl: string;
  publicUrl: string;
  objectKey: string;
  fileName: string;
  mimeType: string;
  expiresInSeconds: number;
}

export interface EventGalleryApiResponse {
  ok: boolean;
  error?: string;
  items?: GalleryPhotoItem[];
  item?: GalleryPhotoItem;
  presigned?: {
    result?: GalleryPresignedUploadTarget;
    original?: GalleryPresignedUploadTarget;
  };
}

function loadHtmlImage(
  src: string,
  useCors: boolean
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (useCors) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

/**
 * Loads an image URL safely for HTML canvas export, falling back to the
 * same-origin R2 proxy route if direct CORS loading is blocked.
 */
export async function loadCorsSafeImage(
  eventCode: string,
  url: string
): Promise<HTMLImageElement> {
  if (!url) {
    throw new Error("Empty image URL");
  }
  if (url.startsWith("data:") || url.startsWith("/") || url.startsWith("blob:")) {
    return loadHtmlImage(url, false);
  }
  try {
    return await loadHtmlImage(url, true);
  } catch {
    if (!eventCode) {
      return loadHtmlImage(url, false);
    }
    const proxyUrl = `/api/events/${encodeURIComponent(eventCode)}/upload-media?proxyUrl=${encodeURIComponent(url)}`;
    return loadHtmlImage(proxyUrl, false);
  }
}

function drawImageCoverInRect(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  rotationDeg = 0,
  filterCss?: string
): void {
  const imgAspect = img.width / Math.max(1, img.height);
  const rectAspect = dw / Math.max(1, dh);

  let drawW = dw;
  let drawH = dh;
  let offsetX = -dw / 2;
  let offsetY = -dh / 2;

  if (imgAspect > rectAspect) {
    drawH = dh;
    drawW = dh * imgAspect;
    offsetX = -drawW / 2;
    offsetY = -dh / 2;
  } else {
    drawW = dw;
    drawH = dw / imgAspect;
    offsetX = -dw / 2;
    offsetY = -drawH / 2;
  }

  ctx.save();
  ctx.translate(dx + dw / 2, dy + dh / 2);
  if (rotationDeg) {
    ctx.rotate((rotationDeg * Math.PI) / 180);
  }
  ctx.beginPath();
  ctx.rect(-dw / 2, -dh / 2, dw, dh);
  ctx.clip();
  if (filterCss && filterCss !== "none") {
    ctx.filter = filterCss;
  }
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  ctx.restore();
}

/**
 * Renders one or more captured photos onto the event's configured output canvas,
 * mapping each shot into its template slot when `photoSlots` are present,
 * and compositing the output PNG overlay on top.
 */
export async function compositeOutputImage(params: {
  eventCode: string;
  sourceUrl: string;
  shots?: string[];
  outputConfig: EventOutputConfig;
  format?: "JPG" | "PNG" | "WEBP";
  includeOverlay?: boolean;
  filterCss?: string;
  quality?: number;
}): Promise<string> {
  const {
    eventCode,
    sourceUrl,
    shots,
    outputConfig,
    format = "JPG",
    includeOverlay = true,
    filterCss,
    quality = 0.92,
  } = params;

  const targetW = outputConfig.outputWidth || 1205;
  const targetH = outputConfig.outputHeight || 1795;

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas not supported");
  }

  ctx.fillStyle = "#09090d";
  ctx.fillRect(0, 0, targetW, targetH);

  const slots: OverlayPhotoSlot[] =
    includeOverlay && Array.isArray(outputConfig.photoSlots)
      ? outputConfig.photoSlots
      : [];

  if (slots.length > 0) {
    const effectiveShots =
      shots && shots.length > 0 ? shots : sourceUrl ? [sourceUrl] : [];
    const loadedCache = new Map<string, HTMLImageElement>();

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const shotUrl =
        effectiveShots[i] ?? effectiveShots[effectiveShots.length - 1] ?? sourceUrl;
      if (!shotUrl) continue;

      let slotImg = loadedCache.get(shotUrl);
      if (!slotImg) {
        slotImg = await loadCorsSafeImage(eventCode, shotUrl);
        loadedCache.set(shotUrl, slotImg);
      }

      const dx = (slot.x / 100) * targetW;
      const dy = (slot.y / 100) * targetH;
      const dw = (slot.width / 100) * targetW;
      const dh = (slot.height / 100) * targetH;
      drawImageCoverInRect(
        ctx,
        slotImg,
        dx,
        dy,
        dw,
        dh,
        slot.rotation ?? 0,
        filterCss
      );
    }
  } else {
    const baseImg = await loadCorsSafeImage(eventCode, sourceUrl);
    drawImageCoverInRect(ctx, baseImg, 0, 0, targetW, targetH, 0, filterCss);
  }

  if (includeOverlay && outputConfig.overlayUrl) {
    try {
      const overlayImg = await loadCorsSafeImage(
        eventCode,
        outputConfig.overlayUrl
      );
      ctx.drawImage(overlayImg, 0, 0, targetW, targetH);
    } catch (err) {
      console.warn("Overlay failed to composite:", err);
    }
  }

  const mime =
    format === "JPG"
      ? "image/jpeg"
      : format === "WEBP"
        ? "image/webp"
        : "image/png";
  return canvas.toDataURL(mime, quality);
}

/**
 * Formats a download filename using Guest Download Page pattern placeholders.
 */
export function formatDownloadFilename(
  pattern: string,
  eventTitle: string,
  eventCode: string,
  conceptTitle: string,
  ext: string
): string {
  const today = new Date().toISOString().slice(0, 10);
  const safeEvent = (eventTitle || "Cekreks").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const safeConcept = (conceptTitle || "Photo").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const sessionId = `${eventCode || "EVT"}-${Date.now().toString().slice(-6)}`;

  const raw = (pattern || "").trim();
  if (!raw) {
    return `cekreks-${safeConcept.toLowerCase()}-${Date.now()}.${ext}`;
  }

  const resolved = raw
    .replace(/\[EventName\]/gi, safeEvent)
    .replace(/\[Nama\]/gi, "Guest")
    .replace(/\[Date\]/gi, today)
    .replace(/\[SessionID\]/gi, sessionId)
    .replace(/[^a-zA-Z0-9_.-]+/g, "_");

  return `${resolved}.${ext}`;
}

/**
 * Formats an ISO timestamp into a concise kiosk-friendly relative label.
 */
export function formatRelativeTimestamp(isoString: string): string {
  const time = new Date(isoString).getTime();
  if (!Number.isFinite(time)) return "JUST NOW";
  const diffSec = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (diffSec < 60) return "JUST NOW";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} MIN${mins === 1 ? "" : "S"} AGO`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} HR${hours === 1 ? "" : "S"} AGO`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} DAY${days === 1 ? "" : "S"} AGO`;
  return new Date(time).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/**
 * Triggers a client-side file download from a data URL or remote image URL.
 */
export async function triggerImageFileDownload(params: {
  url: string;
  filename: string;
  eventCode?: string;
}): Promise<void> {
  const { url, filename, eventCode = "" } = params;
  if (url.startsWith("data:") || url.startsWith("blob:")) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Direct fetch failed");
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objUrl);
  } catch {
    const fallbackUrl = eventCode
      ? `/api/events/${encodeURIComponent(eventCode)}/upload-media?proxyUrl=${encodeURIComponent(url)}`
      : url;
    try {
      const proxyRes = await fetch(fallbackUrl);
      if (!proxyRes.ok) throw new Error("Proxy fetch failed");
      const blob = await proxyRes.blob();
      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objUrl);
    } catch {
      window.open(url, "_blank");
    }
  }
}
