import type {
  CameraImageFilters,
  OutputOverlayTemplateItem,
  OverlayPhotoSlot,
} from "@/lib/event-settings-types";

export interface BuiltinTemplatePreset {
  id: string;
  name: string;
  dimensions: string;
  width: number;
  height: number;
  bgColor: string;
  accentColor: string;
  footerLabel: string;
  slots: Array<{
    id: number;
    x: number; // 0..1
    y: number; // 0..1
    w: number; // 0..1
    h: number; // 0..1
    rot: number;
  }>;
}

export const BUILTIN_SCREEN_TEMPLATES: BuiltinTemplatePreset[] = [
  {
    id: "builtin-tpl-1",
    name: "LEBARAN-MOMEN-1 (3 Box)",
    dimensions: "1205x1795 px",
    width: 1205,
    height: 1795,
    bgColor: "#5c6b09",
    accentColor: "#eab308",
    footerLabel: "Lebaran Momen 1447 H",
    slots: [
      { id: 1, x: 0.08, y: 0.3, w: 0.42, h: 0.25, rot: -3 },
      { id: 2, x: 0.54, y: 0.42, w: 0.38, h: 0.25, rot: 0 },
      { id: 3, x: 0.54, y: 0.12, w: 0.36, h: 0.24, rot: 0 },
    ],
  },
  {
    id: "builtin-tpl-2",
    name: "LEBARAN-MOMEN-2 (2 Polaroid)",
    dimensions: "1205x1795 px",
    width: 1205,
    height: 1795,
    bgColor: "#0c3b6e",
    accentColor: "#38bdf8",
    footerLabel: "Lebaran Momen 1447 H",
    slots: [
      { id: 1, x: 0.08, y: 0.28, w: 0.44, h: 0.34, rot: -4 },
      { id: 2, x: 0.48, y: 0.38, w: 0.44, h: 0.34, rot: 2 },
    ],
  },
  {
    id: "builtin-tpl-3",
    name: "LEBARAN-MOMEN-3 (5 Collage)",
    dimensions: "1205x1795 px",
    width: 1205,
    height: 1795,
    bgColor: "#4d5912",
    accentColor: "#a3e635",
    footerLabel: "Lebaran Momen 1447 H",
    slots: [
      { id: 1, x: 0.07, y: 0.07, w: 0.4, h: 0.28, rot: -2 },
      { id: 2, x: 0.07, y: 0.38, w: 0.86, h: 0.27, rot: 0 },
      { id: 3, x: 0.07, y: 0.68, w: 0.41, h: 0.24, rot: 0 },
      { id: 4, x: 0.52, y: 0.07, w: 0.41, h: 0.28, rot: 0 },
      { id: 5, x: 0.52, y: 0.68, w: 0.41, h: 0.24, rot: 0 },
    ],
  },
  {
    id: "builtin-tpl-4",
    name: "LEBARAN-STRIP-3 (Vertical)",
    dimensions: "1205x1795 px",
    width: 1205,
    height: 1795,
    bgColor: "#134e3a",
    accentColor: "#34d399",
    footerLabel: "Lebaran Momen 1447 H",
    slots: [
      { id: 1, x: 0.08, y: 0.07, w: 0.84, h: 0.27, rot: -2 },
      { id: 2, x: 0.08, y: 0.37, w: 0.84, h: 0.27, rot: 0 },
      { id: 3, x: 0.08, y: 0.67, w: 0.84, h: 0.26, rot: 0 },
    ],
  },
  {
    id: "builtin-tpl-5",
    name: "SINGLE-PORTRAIT (1 Hero)",
    dimensions: "1205x1795 px",
    width: 1205,
    height: 1795,
    bgColor: "#3b1d5e",
    accentColor: "#c084fc",
    footerLabel: "Studio Portrait",
    slots: [{ id: 1, x: 0.1, y: 0.14, w: 0.8, h: 0.65, rot: 0 }],
  },
  {
    id: "builtin-tpl-6",
    name: "GRID-QUAD-4 (4 Box)",
    dimensions: "1205x1795 px",
    width: 1205,
    height: 1795,
    bgColor: "#1e293b",
    accentColor: "#f472b6",
    footerLabel: "Photobooth Studio",
    slots: [
      { id: 1, x: 0.08, y: 0.12, w: 0.4, h: 0.34, rot: 0 },
      { id: 2, x: 0.52, y: 0.12, w: 0.4, h: 0.34, rot: 0 },
      { id: 3, x: 0.08, y: 0.5, w: 0.4, h: 0.34, rot: 0 },
      { id: 4, x: 0.52, y: 0.5, w: 0.4, h: 0.34, rot: 0 },
    ],
  },
];

export const VIRTUAL_CAMERA_PRESETS = [
  { id: "virt-default", name: "Default Virtual Studio Camera" },
  { id: "virt-iriun1", name: "Iriun Webcam (Virtual Feed)" },
  { id: "virt-sony", name: "Sony Camera (Imaging Edge Sim)" },
  { id: "virt-vmix", name: "vMix Video External 2" },
  { id: "virt-dcc", name: "DCC Virtual Camera" },
] as const;

export function buildCameraFilterCss(filters?: CameraImageFilters): string {
  if (!filters) return "none";
  const shadowLift = 1 + (filters.shadows - 100) * 0.002;
  const brightness =
    (filters.exposure / 100) * (filters.highlights / 100) * shadowLift;
  const contrast = (filters.contrast / 100) * (1 + filters.sharpen / 250);
  const saturate = filters.saturation / 100;
  const hue = filters.hue + filters.temp * 0.4;
  const sepia = filters.temp > 0 ? filters.temp / 150 : 0;

  return `brightness(${brightness.toFixed(2)}) contrast(${contrast.toFixed(2)}) saturate(${saturate.toFixed(2)}) hue-rotate(${hue.toFixed(1)}deg) sepia(${sepia.toFixed(2)})`;
}

export function builtinPresetToPhotoSlots(
  preset: BuiltinTemplatePreset
): OverlayPhotoSlot[] {
  return preset.slots.map((slot, idx) => ({
    slotIndex: idx + 1,
    x: Number((slot.x * 100).toFixed(3)),
    y: Number((slot.y * 100).toFixed(3)),
    width: Number((slot.w * 100).toFixed(3)),
    height: Number((slot.h * 100).toFixed(3)),
    ...(slot.rot ? { rotation: slot.rot } : {}),
  }));
}

/**
 * Generates a PNG data URL with transparent photo slots so preset templates
 * work identically to uploaded PNG overlays across preview & kiosk runtime.
 */
export function generatePresetOverlayItem(
  preset: BuiltinTemplatePreset
): OutputOverlayTemplateItem {
  const photoSlots = builtinPresetToPhotoSlots(preset);
  if (typeof document === "undefined") {
    return {
      id: preset.id,
      name: preset.name,
      dimensions: preset.dimensions,
      url: "",
      source: "editor",
      photoSlots,
    };
  }

  const W = 602;
  const H = 898;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return {
      id: preset.id,
      name: preset.name,
      dimensions: preset.dimensions,
      url: "",
      source: "editor",
      photoSlots,
    };
  }

  ctx.fillStyle = preset.bgColor;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 2;
  for (let y = 0; y < H; y += 45) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Draw white polaroid border around each slot before punching out the hole
  preset.slots.forEach((slot) => {
    const sx = slot.x * W;
    const sy = slot.y * H;
    const sw = slot.w * W;
    const sh = slot.h * H;
    ctx.save();
    ctx.translate(sx + sw / 2, sy + sh / 2);
    if (slot.rot) ctx.rotate((slot.rot * Math.PI) / 180);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-sw / 2 - 5, -sh / 2 - 5, sw + 10, sh + 10);
    ctx.restore();
  });

  // Cut out transparent photo holes
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  preset.slots.forEach((slot) => {
    const sx = slot.x * W;
    const sy = slot.y * H;
    const sw = slot.w * W;
    const sh = slot.h * H;
    ctx.save();
    ctx.translate(sx + sw / 2, sy + sh / 2);
    if (slot.rot) ctx.rotate((slot.rot * Math.PI) / 180);
    ctx.fillStyle = "#000000";
    ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  });
  ctx.restore();

  // Footer text
  ctx.fillStyle = "#fef08a";
  ctx.font = "italic bold 24px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(preset.footerLabel, W / 2, H - 30);

  return {
    id: preset.id,
    name: preset.name,
    dimensions: preset.dimensions,
    url: canvas.toDataURL("image/png"),
    source: "editor",
    photoSlots,
  };
}

/**
 * Draws a single frame of the animated virtual studio camera onto a canvas.
 */
export function drawVirtualStudioFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  cameraLabel: string
): void {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#1e1b4b");
  grad.addColorStop(0.5, "#311042");
  grad.addColorStop(1, "#0f172a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 6; i++) {
    const bx = w * 0.5 + Math.cos(t + i * 1.1) * (w * 0.28);
    const by = h * 0.4 + Math.sin(t * 0.8 + i) * (h * 0.25);
    ctx.beginPath();
    ctx.arc(bx, by, 35 + i * 8, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(168, 85, 247, 0.14)";
    ctx.fill();
  }

  const bobY = Math.sin(t * 2) * 6;
  ctx.save();
  ctx.translate(w / 2, h * 0.58 + bobY);

  ctx.fillStyle = "#334155";
  ctx.beginPath();
  ctx.ellipse(0, 140, 135, 110, 0, Math.PI, 0);
  ctx.fill();

  ctx.fillStyle = "#cbd5e1";
  ctx.beginPath();
  ctx.arc(0, -10, 68, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(-58, -82, 116, 44, [18, 18, 4, 4]);
  } else {
    ctx.rect(-58, -82, 116, 44);
  }
  ctx.fill();

  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.arc(-22, -15, 6, 0, Math.PI * 2);
  ctx.arc(22, -15, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 6, 24, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(14, h - 42, w - 28, 28);
  ctx.fillStyle = "#a855f7";
  ctx.font = "bold 12px monospace";
  ctx.fillText(`● LIVE FEED: ${cameraLabel}`, 24, h - 23);
}

export function playWebAudioBeep(freq = 660, durationSec = 0.08): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec);
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Ignore browser autoplay restrictions
  }
}

export function playWebAudioShutter(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const bufferSize = Math.floor(ctx.sampleRate * 0.08);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, ctx.currentTime);
    noise.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
    noise.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Ignore browser autoplay restrictions
  }
}
