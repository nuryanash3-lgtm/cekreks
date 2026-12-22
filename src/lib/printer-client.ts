import type {
  PrintSettingsConfig,
  PrintSharpeningLevel,
  PrinterDeviceConfig,
  PrinterOrientation,
} from "@/lib/event-settings-types";
import { loadCorsSafeImage } from "@/lib/booth-composite";
import type {
  DetectedSystemPrinter,
  PrintersListApiResponse,
} from "@/app/api/printers/route";
import type { PrintJobApiResponse } from "@/app/api/printers/print/route";

export type { DetectedSystemPrinter };

function getPrintCountStorageKey(eventCode: string): string {
  return `cekreks_print_count_${(eventCode || "default").toUpperCase()}`;
}

function getAlternatingSlotStorageKey(eventCode: string): string {
  return `cekreks_print_alt_slot_${(eventCode || "default").toUpperCase()}`;
}

export function getEventPrintCount(eventCode: string): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(getPrintCountStorageKey(eventCode));
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function incrementEventPrintCount(
  eventCode: string,
  amount = 1
): number {
  if (typeof window === "undefined") return amount;
  const next = getEventPrintCount(eventCode) + Math.max(1, amount);
  try {
    window.localStorage.setItem(
      getPrintCountStorageKey(eventCode),
      String(next)
    );
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function resetEventPrintCount(eventCode: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(getPrintCountStorageKey(eventCode));
  } catch {
    // Ignore storage errors
  }
}

export function selectTargetPrinterSlot(
  eventCode: string,
  printConfig: PrintSettingsConfig
): "main" | "secondary" {
  if (!printConfig.bothPrinters) {
    return "main";
  }
  if (typeof window === "undefined") {
    return "main";
  }
  try {
    const key = getAlternatingSlotStorageKey(eventCode);
    const last = window.localStorage.getItem(key);
    const nextSlot: "main" | "secondary" =
      last === "main" ? "secondary" : "main";
    window.localStorage.setItem(key, nextSlot);
    return nextSlot;
  } catch {
    return "main";
  }
}

export async function fetchSystemPrinters(): Promise<PrintersListApiResponse> {
  try {
    const res = await fetch("/api/printers", { cache: "no-store" });
    const data = (await res.json().catch(() => null)) as
      | PrintersListApiResponse
      | null;
    if (!data) {
      return {
        ok: false,
        supported: false,
        platform: "unknown",
        printers: [],
        error: "Respons daftar printer tidak valid.",
      };
    }
    return data;
  } catch {
    return {
      ok: false,
      supported: false,
      platform: "unknown",
      printers: [],
      error: "Gagal menghubungi layanan printer lokal.",
    };
  }
}

function applySharpenFilter(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  level: PrintSharpeningLevel
): void {
  const strength =
    level === "High"
      ? 0.65
      : level === "Medium"
        ? 0.4
        : level === "Low"
          ? 0.2
          : 0;
  if (strength <= 0) return;

  const srcData = ctx.getImageData(0, 0, width, height);
  const src = srcData.data;
  const out = new Uint8ClampedArray(src.length);
  const center = 1 + 4 * strength;
  const side = -strength;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        out[idx] = src[idx];
        out[idx + 1] = src[idx + 1];
        out[idx + 2] = src[idx + 2];
        out[idx + 3] = src[idx + 3];
        continue;
      }

      const up = ((y - 1) * width + x) * 4;
      const down = ((y + 1) * width + x) * 4;
      const left = (y * width + (x - 1)) * 4;
      const right = (y * width + (x + 1)) * 4;

      for (let c = 0; c < 3; c++) {
        out[idx + c] =
          src[idx + c] * center +
          (src[up + c] + src[down + c] + src[left + c] + src[right + c]) * side;
      }
      out[idx + 3] = src[idx + 3];
    }
  }

  ctx.putImageData(new ImageData(out, width, height), 0, 0);
}

/**
 * Applies hardware orientation / autorotate, fine-tuning (brightness, fade,
 * scale, X/Y offset), and print sharpening into a PNG data URL ready for print.
 */
export async function applyPrintAdjustmentsToDataUrl(params: {
  eventCode?: string;
  sourceDataUrl: string;
  printer: PrinterDeviceConfig;
  sharpening: PrintSharpeningLevel;
  autorotate: boolean;
}): Promise<string> {
  const { eventCode = "", sourceDataUrl, printer, sharpening, autorotate } = params;
  const img = await loadCorsSafeImage(eventCode, sourceDataUrl);

  const imgIsLandscape = img.width > img.height;
  let rotate90 = false;
  if (printer.orientation === "PORTRAIT" && imgIsLandscape) {
    rotate90 = autorotate;
  } else if (printer.orientation === "LANDSCAPE" && !imgIsLandscape) {
    rotate90 = autorotate;
  }

  const baseW = rotate90 ? img.height : img.width;
  const baseH = rotate90 ? img.width : img.height;

  // Cap canvas dimension to a crisp print-friendly max (2400px) so payload stays fast
  const maxDim = 2400;
  const downscale = Math.min(1, maxDim / Math.max(1, baseW, baseH));
  const outW = Math.max(1, Math.round(baseW * downscale));
  const outH = Math.max(1, Math.round(baseH * downscale));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return sourceDataUrl;
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outW, outH);

  const ft = printer.fineTuningEnabled;
  const brightnessPct = ft ? Math.max(40, Math.min(180, 100 + printer.brightness * 1.5)) : 100;
  const scaleFactor = ft ? Math.max(0.5, Math.min(1.5, 1 - printer.scale / 100)) : 1;
  const offsetXPx = ft ? (printer.xOffset / 100) * outW * 0.5 : 0;
  const offsetYPx = ft ? (-printer.yOffset / 100) * outH * 0.5 : 0;

  ctx.save();
  ctx.translate(outW / 2 + offsetXPx, outH / 2 + offsetYPx);
  ctx.scale(scaleFactor, scaleFactor);
  if (rotate90) {
    ctx.rotate(Math.PI / 2);
  }
  if (brightnessPct !== 100) {
    ctx.filter = `brightness(${brightnessPct}%)`;
  }

  const drawW = rotate90 ? outH : outW;
  const drawH = rotate90 ? outW : outH;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (ft && printer.fade > 0) {
    const fadeAlpha = Math.min(0.6, Math.max(0, printer.fade / 100));
    ctx.fillStyle = `rgba(255, 255, 255, ${fadeAlpha})`;
    ctx.fillRect(0, 0, outW, outH);
  }

  if (sharpening !== "None") {
    applySharpenFilter(ctx, outW, outH, sharpening);
  }

  return canvas.toDataURL("image/png");
}

function getCssPageSize(paper: string, orientation: PrinterOrientation): string {
  const clean = paper.toLowerCase();
  let size = "4in 6in";
  if (clean.includes("5x7") || clean.includes("13x18")) {
    size = "5in 7in";
  } else if (clean.includes("6x8") || clean.includes("15x20")) {
    size = "6in 8in";
  } else if (clean.includes("a4")) {
    size = "A4";
  } else if (clean.includes("a5")) {
    size = "A5";
  }

  if (orientation === "LANDSCAPE") return `${size} landscape`;
  if (orientation === "PORTRAIT") return `${size} portrait`;
  return size;
}

/**
 * Prints an image using a hidden iframe so Chrome `--kiosk-printing` works
 * silently without triggering browser popup blockers on auto-print.
 */
export function printViaHiddenIframe(params: {
  imageDataUrl: string;
  orientation: PrinterOrientation;
  paperSize: string;
  jobTitle?: string;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new Error("Browser document tidak tersedia."));
      return;
    }

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    iframe.setAttribute("aria-hidden", "true");

    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    };

    const pageSizeCss = getCssPageSize(params.paperSize, params.orientation);
    const safeTitle = (params.jobTitle || "Cekreks Print").replace(/[<>&"]/g, "");

    iframe.onload = () => {
      try {
        const win = iframe.contentWindow;
        if (!win) {
          cleanup();
          reject(new Error("Gagal membuka frame cetak browser."));
          return;
        }
        const img = win.document.getElementById("print-target") as HTMLImageElement | null;
        const triggerPrint = () => {
          win.addEventListener("afterprint", cleanup, { once: true });
          win.focus();
          win.print();
          setTimeout(cleanup, 15000);
          resolve();
        };

        if (img && !img.complete) {
          img.onload = triggerPrint;
          img.onerror = () => {
            cleanup();
            reject(new Error("Gagal memuat gambar pada frame cetak."));
          };
        } else {
          triggerPrint();
        }
      } catch (err) {
        cleanup();
        reject(err instanceof Error ? err : new Error("Gagal mencetak via browser."));
      }
    };

    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      cleanup();
      reject(new Error("Gagal membuat dokumen cetak."));
      return;
    }

    doc.open();
    doc.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${safeTitle}</title>
<style>
  @page { size: ${pageSizeCss}; margin: 0; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    background: #ffffff;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  img {
    width: 100vw;
    height: 100vh;
    object-fit: contain;
    display: block;
  }
</style>
</head>
<body>
  <img id="print-target" src="${params.imageDataUrl}" alt="Print Photo" />
</body>
</html>`);
    doc.close();
  });
}

export function buildTestPageDataUrl(
  printer: PrinterDeviceConfig,
  eventTitle = "CEKREKS PHOTOBOOTH"
): string {
  const isLandscape = printer.orientation === "LANDSCAPE";
  const width = isLandscape ? 1800 : 1200;
  const height = isLandscape ? 1200 : 1800;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  // Alignment border & corner ticks
  ctx.strokeStyle = "#7c3aed";
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  ctx.strokeStyle = "#e4e4e7";
  ctx.lineWidth = 2;
  for (let x = 120; x < width; x += 120) {
    ctx.beginPath();
    ctx.moveTo(x, 24);
    ctx.lineTo(x, height - 24);
    ctx.stroke();
  }
  for (let y = 120; y < height; y += 120) {
    ctx.beginPath();
    ctx.moveTo(24, y);
    ctx.lineTo(width - 24, y);
    ctx.stroke();
  }

  ctx.fillStyle = "#18181b";
  ctx.textAlign = "center";
  ctx.font = "bold 54px sans-serif";
  ctx.fillText("CEKREKS.ID PRINT TEST", width / 2, 180);

  ctx.fillStyle = "#7c3aed";
  ctx.font = "bold 32px sans-serif";
  ctx.fillText(eventTitle.toUpperCase(), width / 2, 240);

  const lines = [
    `Printer: ${printer.name}`,
    `Paper: ${printer.paper} (${printer.finish})`,
    `Orientation: ${printer.orientation}`,
    `Fine-Tuning: ${printer.fineTuningEnabled ? "ON" : "OFF"}`,
    `Brightness: ${printer.brightness} | Fade: ${printer.fade} | Scale: ${printer.scale}`,
    `Offset X: ${printer.xOffset} | Offset Y: ${printer.yOffset}`,
    `Timestamp: ${new Date().toLocaleString("id-ID")}`,
  ];

  ctx.fillStyle = "#27272a";
  ctx.font = "28px monospace";
  lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, 360 + idx * 54);
  });

  // Color calibration swatches
  const swatches = ["#000000", "#ef4444", "#22c55e", "#3b82f6", "#eab308", "#a855f7"];
  const swatchSize = 90;
  const totalW = swatches.length * swatchSize + (swatches.length - 1) * 20;
  const startX = (width - totalW) / 2;
  const swatchY = height - 220;
  swatches.forEach((color, idx) => {
    ctx.fillStyle = color;
    ctx.fillRect(startX + idx * (swatchSize + 20), swatchY, swatchSize, swatchSize);
  });

  return canvas.toDataURL("image/png");
}

export interface ExecuteBoothPrintResult {
  ok: boolean;
  method?: "direct-os" | "browser-dialog";
  printerName?: string;
  slot?: "main" | "secondary";
  copies?: number;
  message: string;
}

export async function executeBoothPrint(params: {
  eventCode: string;
  eventTitle?: string;
  imageDataUrl: string;
  printConfig: PrintSettingsConfig;
  copies?: number;
  sessionPrintCount?: number;
  forceSlot?: "main" | "secondary";
  bypassLimits?: boolean;
}): Promise<ExecuteBoothPrintResult> {
  const {
    eventCode,
    eventTitle = "Cekreks Event",
    imageDataUrl,
    printConfig,
    copies = 1,
    sessionPrintCount = 0,
    forceSlot,
    bypassLimits = false,
  } = params;

  if (!bypassLimits && !printConfig.enablePrinting) {
    return {
      ok: false,
      message: "Fitur cetak dinonaktifkan di Print Settings.",
    };
  }

  const safeCopies = Math.max(
    1,
    Math.min(printConfig.maxCopies || 1, Math.round(copies))
  );

  if (!bypassLimits && printConfig.limitPrints) {
    const currentEventCount = getEventPrintCount(eventCode);
    if (
      printConfig.perEvent > 0 &&
      currentEventCount + safeCopies > printConfig.perEvent
    ) {
      return {
        ok: false,
        message: `Batas cetak per event (${printConfig.perEvent}) telah tercapai.`,
      };
    }
    if (
      printConfig.perSession > 0 &&
      sessionPrintCount + safeCopies > printConfig.perSession
    ) {
      return {
        ok: false,
        message: `Batas cetak per sesi (${printConfig.perSession}) telah tercapai.`,
      };
    }
  }

  const slot = forceSlot ?? selectTargetPrinterSlot(eventCode, printConfig);
  const targetPrinter = printConfig.printers[slot];

  const adjustedDataUrl = await applyPrintAdjustmentsToDataUrl({
    eventCode,
    sourceDataUrl: imageDataUrl,
    printer: targetPrinter,
    sharpening: printConfig.sharpening,
    autorotate: printConfig.autorotate,
  });

  try {
    const res = await fetch("/api/printers/print", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        printerName: targetPrinter.name,
        imageDataUrl: adjustedDataUrl,
        paperSize: targetPrinter.paper,
        orientation: targetPrinter.orientation,
        copies: safeCopies,
        jobTitle: `${eventTitle} (${eventCode || "BOOTH"})`,
      }),
    });

    const data = (await res.json().catch(() => null)) as
      | PrintJobApiResponse
      | null;

    if (res.ok && data?.ok) {
      if (!bypassLimits) {
        incrementEventPrintCount(eventCode, safeCopies);
      }
      const usedName = data.printerName || targetPrinter.name;
      return {
        ok: true,
        method: "direct-os",
        printerName: usedName,
        slot,
        copies: safeCopies,
        message: `Foto berhasil dikirim ke printer ${usedName}!`,
      };
    }

    if (data && !data.fallbackToBrowser && data.error && res.status === 401) {
      return {
        ok: false,
        message: data.error,
      };
    }
  } catch {
    // Fall back to browser hidden-iframe printing below
  }

  // Fallback: hidden iframe browser print (no popup blocker, compatible with --kiosk-printing)
  await printViaHiddenIframe({
    imageDataUrl: adjustedDataUrl,
    orientation: targetPrinter.orientation,
    paperSize: targetPrinter.paper,
    jobTitle: `${eventTitle} (${eventCode || "BOOTH"})`,
  });

  if (!bypassLimits) {
    incrementEventPrintCount(eventCode, safeCopies);
  }

  return {
    ok: true,
    method: "browser-dialog",
    printerName: targetPrinter.name,
    slot,
    copies: safeCopies,
    message: `Membuka cetak browser untuk ${targetPrinter.name}...`,
  };
}
