"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  Film,
  Infinity as InfinityIcon,
  LayoutTemplate,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sliders,
  Trash2,
  Video,
  X,
} from "lucide-react";
import {
  type CameraImageFilters,
  type CaptureMode,
  DEFAULT_CAMERA_IMAGE_FILTERS,
  DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  type KonvensionalRotation,
  type OutputOverlayTemplateItem,
  type ScreenKonvensionalConfig,
} from "@/lib/event-settings-types";
import {
  BUILTIN_SCREEN_TEMPLATES,
  type BuiltinTemplatePreset,
  generatePresetOverlayItem,
  VIRTUAL_CAMERA_PRESETS,
} from "@/lib/screen-konvensional-helpers";

export interface DetectedCameraDevice {
  deviceId: string;
  label: string;
}

interface ScreenEditorProps {
  config: ScreenKonvensionalConfig;
  setConfig: React.Dispatch<React.SetStateAction<ScreenKonvensionalConfig>>;
  previewView: "live" | "review";
  setPreviewView: (view: "live" | "review") => void;
  isSimulating: boolean;
  onStartSimulation: () => void;
  onCancelSimulation: () => void;
  overlayUrl?: string;
  overlayInfo?: { name: string; dimensions: string };
  customOverlays?: OutputOverlayTemplateItem[];
  onSelectOverlay?: (item: OutputOverlayTemplateItem) => void;
  onClearOverlay?: () => void;
  cameraDevices: DetectedCameraDevice[];
  cameraStatusText: string;
  isVirtualCamera: boolean;
  isScanningCameras: boolean;
  onScanCameras: (notify?: boolean) => void;
  onToast?: (
    message: string,
    type?: "info" | "success" | "warning" | "error"
  ) => void;
}

function sliderBackground(value: number, min: number, max: number): string {
  const safeSpan = Math.max(0.0001, max - min);
  const pct = Math.min(100, Math.max(0, ((value - min) / safeSpan) * 100));
  return `linear-gradient(to right, #c654ab 0%, #a753d8 ${pct * 0.5}%, #8d52fd ${pct}%, #374151 ${pct}%)`;
}

export default function ScreenEditor({
  config,
  setConfig,
  previewView,
  setPreviewView,
  isSimulating,
  onStartSimulation,
  onCancelSimulation,
  overlayUrl = "",
  overlayInfo = { name: "custom_editor_frame.png", dimensions: "1205x1795 px" },
  customOverlays = [],
  onSelectOverlay,
  onClearOverlay,
  cameraDevices,
  cameraStatusText,
  isVirtualCamera,
  isScanningCameras,
  onScanCameras,
  onToast,
}: ScreenEditorProps) {
  const [accordions, setAccordions] = useState<Record<CaptureMode, boolean>>({
    photo: true,
    gif: false,
    boomerang: false,
    video: false,
  });

  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [tempTemplateSelectionId, setTempTemplateSelectionId] = useState<string>("");

  const activeCustomOverlay = useMemo(
    () =>
      overlayUrl
        ? customOverlays.find((item) => item.url === overlayUrl)
        : undefined,
    [customOverlays, overlayUrl]
  );

  const activeSlotCount = useMemo(() => {
    if (activeCustomOverlay?.photoSlots?.length) {
      return activeCustomOverlay.photoSlots.length;
    }
    const matchingBuiltin = BUILTIN_SCREEN_TEMPLATES.find(
      (t) => t.name === overlayInfo.name
    );
    if (matchingBuiltin) {
      return matchingBuiltin.slots.length;
    }
    const starred = customOverlays.find((t) => Boolean(t.favorite));
    if (starred?.photoSlots?.length) {
      return starred.photoSlots.length;
    }
    return 3;
  }, [activeCustomOverlay, customOverlays, overlayInfo.name]);

  const activeTemplateShortName = useMemo(() => {
    if (activeCustomOverlay?.name) {
      return activeCustomOverlay.name.replace(/\.png$/i, "");
    }
    if (overlayUrl && overlayInfo.name) {
      return overlayInfo.name.replace(/\.png$/i, "");
    }
    return BUILTIN_SCREEN_TEMPLATES[0].name.split(" ")[0];
  }, [activeCustomOverlay, overlayInfo.name, overlayUrl]);

  const updateField = <K extends keyof ScreenKonvensionalConfig>(
    key: K,
    value: ScreenKonvensionalConfig[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const updateFilter = <K extends keyof CameraImageFilters>(
    key: K,
    value: number
  ) => {
    setConfig((prev) => ({
      ...prev,
      cameraFilters: {
        ...prev.cameraFilters,
        [key]: value,
      },
    }));
  };

  const handleToggleStartButton = (enabled: boolean) => {
    updateField("useStartButton", enabled);
    if (!enabled) {
      setPreviewView("live");
      onToast?.(
        "Tombol START OFF: Countdown langsung berjalan otomatis!",
        "info"
      );
      if (!isSimulating) {
        onStartSimulation();
      }
    } else {
      if (isSimulating) {
        onCancelSimulation();
      }
      onToast?.(
        "Tombol START ON: Klik tombol START di bawah preview untuk memulai countdown.",
        "success"
      );
    }
  };

  const toggleCaptureMode = (mode: CaptureMode, enabled: boolean) => {
    setConfig((prev) => {
      const nextModes = { ...prev.modesEnabled, [mode]: enabled };
      let nextActive = prev.activeMode;
      if (enabled) {
        nextActive = mode;
      } else if (prev.activeMode === mode) {
        const order: CaptureMode[] = ["photo", "gif", "boomerang", "video"];
        const fallback = order.find((m) => nextModes[m]);
        if (fallback) {
          nextActive = fallback;
        }
      }
      return {
        ...prev,
        modesEnabled: nextModes,
        activeMode: nextActive,
      };
    });
    if (enabled) {
      setAccordions((prev) => ({ ...prev, [mode]: true }));
    }
    onToast?.(
      `${mode.toUpperCase()} Mode ${enabled ? "DIAKTIFKAN (ON)" : "DINONAKTIFKAN (OFF)"}`,
      enabled ? "success" : "info"
    );
  };

  const handleSelectActiveMode = (mode: CaptureMode) => {
    if (!config.modesEnabled[mode]) {
      onToast?.(
        `Aktifkan switch "${mode.toUpperCase()} SETTINGS" ke ON terlebih dahulu!`,
        "warning"
      );
      return;
    }
    updateField("activeMode", mode);
    setPreviewView("live");
    onToast?.(`Mode aktif diubah ke: ${mode.toUpperCase()}`, "info");
  };

  const toggleAccordion = (mode: CaptureMode) => {
    setAccordions((prev) => ({ ...prev, [mode]: !prev[mode] }));
  };

  const handleResetAll = () => {
    onCancelSimulation();
    setConfig({
      ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
      cameraFilters: { ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG.cameraFilters },
      modesEnabled: { ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG.modesEnabled },
      photoSettings: { ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG.photoSettings },
      gifSettings: { ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG.gifSettings },
      boomSettings: { ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG.boomSettings },
      videoSettings: { ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG.videoSettings },
    });
    setAccordions({
      photo: true,
      gif: false,
      boomerang: false,
      video: false,
    });
    onToast?.("Pengaturan Screen Konvensional dikembalikan ke default.", "info");
  };

  const handleResetFilters = () => {
    updateField("cameraFilters", { ...DEFAULT_CAMERA_IMAGE_FILTERS });
    onToast?.("Filter kamera dikembalikan ke default.", "info");
  };

  const openTemplateModal = () => {
    if (activeCustomOverlay) {
      setTempTemplateSelectionId(`custom:${activeCustomOverlay.id}`);
    } else {
      const matched = BUILTIN_SCREEN_TEMPLATES.find(
        (t) => t.name === overlayInfo.name
      );
      setTempTemplateSelectionId(
        matched ? `builtin:${matched.id}` : `builtin:${BUILTIN_SCREEN_TEMPLATES[0].id}`
      );
    }
    setIsTemplateModalOpen(true);
  };

  const handleConfirmTemplate = () => {
    if (tempTemplateSelectionId.startsWith("custom:")) {
      const id = tempTemplateSelectionId.slice("custom:".length);
      const chosen = customOverlays.find((item) => item.id === id);
      if (chosen) {
        onSelectOverlay?.(chosen);
        const count = chosen.photoSlots?.length || 1;
        onToast?.(
          `Template "${chosen.name}" dipilih (${count} kali countdown).`,
          "success"
        );
      }
    } else if (tempTemplateSelectionId.startsWith("builtin:")) {
      const id = tempTemplateSelectionId.slice("builtin:".length);
      const preset: BuiltinTemplatePreset =
        BUILTIN_SCREEN_TEMPLATES.find((t) => t.id === id) ??
        BUILTIN_SCREEN_TEMPLATES[0];
      const generated = generatePresetOverlayItem(preset);
      onSelectOverlay?.(generated);
      onToast?.(
        `Template "${preset.name}" dipilih (${preset.slots.length} kali countdown).`,
        "success"
      );
    }
    setIsTemplateModalOpen(false);
    if (!config.useStartButton && !isSimulating) {
      setPreviewView("live");
      onStartSimulation();
    }
  };

  const captureToggles = [
    {
      key: "showLive",
      label: "SHOW LIVE VIEW",
      desc: "Display video preview during countdown",
    },
    {
      key: "cropLive",
      label: "CROP LIVE VIEW",
      desc: "Match template aspect ratio",
    },
    {
      key: "mirrorLive",
      label: "MIRROR LIVE VIEW",
      desc: "Mirror guest movement",
    },
    {
      key: "autoTrigger",
      label: "AUTO TRIGGER CAMERA",
      desc: "Capture photo at end of countdown",
    },
    {
      key: "flashWhite",
      label: "FLASH SCREEN WHITE",
      desc: "White flash before capture",
    },
    {
      key: "cancelBtn",
      label: "CANCEL BUTTON",
      desc: "Show cancel button during session",
    },
  ] as const;

  const filterControls: Array<{
    key: keyof CameraImageFilters;
    label: string;
    min: number;
    max: number;
    suffix: string;
  }> = [
    { key: "exposure", label: "EXPOSURE", min: 50, max: 150, suffix: "%" },
    { key: "contrast", label: "CONTRAST", min: 50, max: 150, suffix: "%" },
    { key: "highlights", label: "HIGHLIGHTS", min: 50, max: 150, suffix: "%" },
    { key: "shadows", label: "SHADOWS", min: 50, max: 150, suffix: "%" },
    { key: "saturation", label: "SATURATION", min: 0, max: 200, suffix: "%" },
    { key: "temp", label: "TEMP (WARM/COOL)", min: -50, max: 50, suffix: "" },
    { key: "hue", label: "HUE TINT", min: -180, max: 180, suffix: "°" },
    { key: "sharpen", label: "SHARPEN", min: 0, max: 100, suffix: "%" },
  ];

  const modeCards = [
    { id: "photo" as const, icon: Camera, label: "PHOTO", sub: "Instant print" },
    { id: "gif" as const, icon: Film, label: "GIF", sub: "Animated" },
    {
      id: "boomerang" as const,
      icon: InfinityIcon,
      label: "BOOMERANG",
      sub: "Mini video",
    },
    { id: "video" as const, icon: Video, label: "VIDEO", sub: "Clip" },
  ];

  const filters = config.cameraFilters ?? DEFAULT_CAMERA_IMAGE_FILTERS;

  return (
    <div className="space-y-5 pb-8">
      <style jsx>{`
        .konv-range {
          -webkit-appearance: none;
          appearance: none;
          height: 6px;
          border-radius: 999px;
          cursor: pointer;
          outline: none;
        }
        .konv-range::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          height: 16px;
          width: 16px;
          border-radius: 50%;
          background: #e5e7eb;
          border: 2px solid #9333ea;
          box-shadow: 0 0 8px rgba(168, 85, 247, 0.7);
          transition: transform 0.15s ease;
        }
        .konv-range::-webkit-slider-thumb:hover {
          transform: scale(1.15);
          background: #ffffff;
        }
        .konv-range::-moz-range-thumb {
          height: 16px;
          width: 16px;
          border-radius: 50%;
          background: #e5e7eb;
          border: 2px solid #9333ea;
          box-shadow: 0 0 8px rgba(168, 85, 247, 0.7);
        }
      `}</style>

      {/* Top Header Toolbar (V2.0 PRO + Choose Template + Reset) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#262433]">
        <div className="flex items-center gap-2.5">
          <span className="px-2.5 py-0.5 text-[10px] font-bold bg-[#a753d8]/20 text-[#d8b4fe] border border-[#a753d8]/40 rounded-full">
            V2.0 PRO
          </span>
          <span className="text-[11px] text-gray-400 hidden sm:inline">
            Konfigurasi Capture Screen, Hardware Kamera &amp; Mode Output
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openTemplateModal}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#a753d8]/15 hover:bg-[#a753d8]/25 border border-[#a753d8]/40 text-[#d8b4fe] text-xs font-semibold transition cursor-pointer"
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            <span>
              Template:{" "}
              <strong className="text-white">{activeTemplateShortName}</strong> (
              {activeSlotCount} Slot)
            </span>
          </button>

          <button
            type="button"
            onClick={handleResetAll}
            title="Reset ke pengaturan default"
            className="flex items-center gap-1.5 bg-[#100f16] hover:bg-white/10 text-gray-300 hover:text-white text-xs font-semibold px-3 py-1.5 rounded-lg border border-[#262433] transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: CAPTURE SCREEN SETTINGS */}
      <section className="bg-[#191822]/70 border border-[#262433] rounded-xl p-4">
        <h2 className="text-xs font-bold tracking-wider text-gray-400 uppercase mb-3 flex items-center gap-2">
          <Sliders className="w-3.5 h-3.5 text-[#d8b4fe]" />
          <span>CAPTURE SCREEN SETTINGS</span>
        </h2>

        {/* Grid Toggles */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
          {captureToggles.map((item) => {
            const enabled = config[item.key];
            return (
              <div
                key={item.key}
                className="bg-[#100f16] border border-[#262433] rounded-xl p-3 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-bold text-gray-100">
                    {item.label}
                  </div>
                  <div className="text-[11px] text-gray-500">{item.desc}</div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => updateField(item.key, e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-[#c654ab] peer-checked:via-[#a753d8] peer-checked:to-[#8d52fd]" />
                </label>
              </div>
            );
          })}

          {/* START BUTTON MODE */}
          <div className="bg-[#100f16] border border-[#a753d8]/40 rounded-xl p-3 flex items-center justify-between gap-3 md:col-span-2">
            <div>
              <div className="text-xs font-bold text-gray-100 flex flex-wrap items-center gap-2">
                <span>START BUTTON</span>
                <span
                  className={`px-1.5 py-0.5 text-[9px] font-bold rounded border ${
                    config.useStartButton
                      ? "bg-[#a753d8]/20 text-[#d8b4fe] border-[#a753d8]/40"
                      : "bg-emerald-600/30 text-emerald-300 border-emerald-500/40"
                  }`}
                >
                  {config.useStartButton ? "ON (MANUAL)" : "OFF (AUTO)"}
                </span>
              </div>
              <div className="text-[11px] text-gray-400 mt-0.5">
                ON: Tampilkan tombol START di bawah preview (countdown menunggu
                klik) • OFF: Countdown jalan otomatis
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={config.useStartButton}
                onChange={(e) => handleToggleStartButton(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-[#c654ab] peer-checked:via-[#a753d8] peer-checked:to-[#8d52fd]" />
            </label>
          </div>
        </div>

        {/* Row: Rotation, Countdown Color, Synchronize Template */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-4 items-end">
          <div className="md:col-span-4">
            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1.5">
              LIVE VIEW ROTATION
            </label>
            <select
              value={config.rotation}
              onChange={(e) =>
                updateField("rotation", e.target.value as KonvensionalRotation)
              }
              className="w-full bg-[#100f16] border border-[#262433] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#a753d8] cursor-pointer"
            >
              <option value="0" className="bg-[#13121a]">
                0 degrees
              </option>
              <option value="90" className="bg-[#13121a]">
                90 degrees
              </option>
              <option value="180" className="bg-[#13121a]">
                180 degrees
              </option>
              <option value="270" className="bg-[#13121a]">
                270 degrees
              </option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1.5">
              COUNTDOWN COLOR
            </label>
            <div className="flex items-center gap-2 bg-[#100f16] border border-[#262433] rounded-xl px-2.5 py-1.5">
              <input
                type="color"
                value={config.countdownColor}
                onChange={(e) => updateField("countdownColor", e.target.value)}
                className="w-6 h-6 rounded cursor-pointer bg-transparent border-0"
              />
              <span className="text-xs font-mono text-gray-300 uppercase">
                {config.countdownColor}
              </span>
            </div>
          </div>

          <div className="md:col-span-5 bg-[#100f16] border border-[#262433] rounded-xl p-2.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-gray-100">
                SINCRONIZE TEMPLATE
              </div>
              <div className="text-[10px] text-gray-500">
                Show camera preview in Template
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={config.syncTemplate}
                onChange={(e) => updateField("syncTemplate", e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-[#c654ab] peer-checked:via-[#a753d8] peer-checked:to-[#8d52fd]" />
            </label>
          </div>
        </div>

        {/* Photo Thumbnails Position */}
        <div className="bg-[#100f16] border border-[#262433] rounded-xl p-3">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-xs font-bold text-gray-100">
                PHOTO THUMBNAILS
              </div>
              <div className="text-[11px] text-gray-500">
                Tampilkan slot thumbnail foto di layar capture
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={config.thumbnails}
                onChange={(e) => updateField("thumbnails", e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-[#c654ab] peer-checked:via-[#a753d8] peer-checked:to-[#8d52fd]" />
            </label>
          </div>

          <div
            className={`grid grid-cols-3 gap-2 transition-opacity ${
              config.thumbnails ? "opacity-100" : "opacity-40 pointer-events-none"
            }`}
          >
            {(["bottom", "right", "top"] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => updateField("thumbPos", pos)}
                className={`py-2 px-2 rounded-lg text-[10px] sm:text-[11px] font-bold tracking-wider uppercase transition cursor-pointer ${
                  config.thumbPos === pos
                    ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-white shadow-sm"
                    : "bg-[#191822] text-gray-400 hover:text-white border border-[#262433]"
                }`}
              >
                POSITION: {pos.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 2: TWO-COLUMN MIDDLE AREA (SWITCHER & BEHAVIOR vs CAMERA HARDWARE) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left Sub-Column (5 cols) */}
        <div className="xl:col-span-5 flex flex-col gap-4">
          {/* LIVE PREVIEW SCREEN SWITCHER */}
          <div className="bg-[#191822]/70 border border-[#262433] rounded-xl p-4">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#d8b4fe] shrink-0" />
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  LIVE PREVIEW SCREEN SWITCHER
                </h3>
              </div>
              <span className="text-[10px] text-gray-500 shrink-0">
                Updates right preview
              </span>
            </div>
            <p className="text-[11px] text-gray-400 mb-3 leading-relaxed">
              Switch between live camera view and review photo confirmation
              screen to customize button layout and colors live:
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPreviewView("live")}
                className={`w-full py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  previewView === "live"
                    ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-white shadow-[0_2px_8px_rgba(141,82,253,0.14)]"
                    : "bg-[#100f16] hover:bg-gray-800 border border-[#262433] text-gray-300"
                }`}
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>1. LIVE CAMERA</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewView("review")}
                className={`w-full py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  previewView === "review"
                    ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-white shadow-[0_2px_8px_rgba(141,82,253,0.14)]"
                    : "bg-[#100f16] hover:bg-gray-800 border border-[#262433] text-gray-300"
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>2. REVIEW SCREEN</span>
              </button>
            </div>
          </div>

          {/* CAPTURE BEHAVIOR & TIMING */}
          <div className="bg-[#191822]/70 border border-[#262433] rounded-xl p-4 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="w-2 h-2 rounded-full bg-yellow-400" />
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  CAPTURE BEHAVIOR &amp; TIMING
                </h3>
              </div>

              <div className="mb-3">
                <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1.5">
                  CAPTURE HEADER TEXT
                </label>
                <input
                  type="text"
                  value={config.headerText}
                  onChange={(e) => updateField("headerText", e.target.value)}
                  placeholder="Strike a Pose"
                  className="w-full bg-[#100f16] border border-[#262433] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#a753d8]"
                />
              </div>

              <div className="space-y-2.5">
                <label className="flex items-start gap-3 bg-[#100f16] border border-[#262433] rounded-xl p-3 cursor-pointer hover:border-[#a753d8]/45 transition">
                  <input
                    type="checkbox"
                    checked={config.showPngGuide}
                    onChange={(e) =>
                      updateField("showPngGuide", e.target.checked)
                    }
                    className="mt-0.5 w-4 h-4 rounded accent-[#a753d8] cursor-pointer shrink-0"
                  />
                  <div>
                    <div className="text-xs font-bold text-gray-100">
                      SHOW PNG FRAME GUIDE
                    </div>
                    <div className="text-[10px] text-gray-500">
                      Display the selected template frame overlay during capture
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-3 bg-[#100f16] border border-[#262433] rounded-xl p-3 cursor-pointer hover:border-[#a753d8]/45 transition">
                  <input
                    type="checkbox"
                    checked={config.reviewBeforeProcess}
                    onChange={(e) =>
                      updateField("reviewBeforeProcess", e.target.checked)
                    }
                    className="mt-0.5 w-4 h-4 rounded accent-[#a753d8] cursor-pointer shrink-0"
                  />
                  <div>
                    <div className="text-xs font-bold text-gray-100">
                      REVIEW PHOTO BEFORE PROCESSING
                    </div>
                    <div className="text-[10px] text-gray-500">
                      Allows user to retake or confirm photo after session
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-3 bg-[#100f16] border border-[#262433] rounded-xl p-3 cursor-pointer hover:border-[#a753d8]/45 transition">
                  <input
                    type="checkbox"
                    checked={config.whiteScreenFlash}
                    onChange={(e) =>
                      updateField("whiteScreenFlash", e.target.checked)
                    }
                    className="mt-0.5 w-4 h-4 rounded accent-[#a753d8] cursor-pointer shrink-0"
                  />
                  <div>
                    <div className="text-xs font-bold text-gray-100">
                      WHITE SCREEN FLASH
                    </div>
                    <div className="text-[10px] text-gray-500">
                      Simulates studio flash effect at 0s countdown
                    </div>
                  </div>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sub-Column (7 cols): CAMERA HARDWARE & FILTERS */}
        <div className="xl:col-span-7 bg-[#191822]/70 border border-[#262433] rounded-xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#a753d8]" />
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  CAMERA HARDWARE &amp; FILTERS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onScanCameras(true)}
                disabled={isScanningCameras}
                className="px-3 py-1.5 rounded-lg bg-[#a753d8]/20 hover:bg-gradient-to-r hover:from-[#c654ab] hover:via-[#a753d8] hover:to-[#8d52fd] text-[#d8b4fe] hover:text-white border border-[#a753d8]/45 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isScanningCameras ? "animate-spin" : ""}`}
                />
                <span>SCAN CAMERAS</span>
              </button>
            </div>

            {/* Camera Source Dropdown */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] font-bold text-gray-400 uppercase">
                  CAMERA SOURCE (WEBCAM)
                </label>
                <span
                  className={`text-[10px] font-semibold ${
                    isVirtualCamera ? "text-amber-400" : "text-emerald-400"
                  }`}
                >
                  ● {cameraStatusText}
                </span>
              </div>
              <select
                value={config.cameraSourceId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  updateField("cameraSourceId", nextId);
                  const optLabel =
                    e.target.options[e.target.selectedIndex]?.text || nextId;
                  onToast?.(`Kamera beralih ke: ${optLabel}`, "info");
                }}
                className="w-full bg-[#100f16] border border-[#262433] rounded-xl px-3.5 py-2.5 text-xs font-medium text-white focus:outline-none focus:border-[#a753d8] cursor-pointer"
              >
                {cameraDevices.length > 0 ? (
                  cameraDevices.map((dev) => (
                    <option
                      key={dev.deviceId}
                      value={dev.deviceId}
                      className="bg-[#13121a]"
                    >
                      {dev.label}
                    </option>
                  ))
                ) : (
                  <option value="default" className="bg-[#13121a]">
                    Default Camera
                  </option>
                )}
                {VIRTUAL_CAMERA_PRESETS.map((vp) => (
                  <option key={vp.id} value={vp.id} className="bg-[#13121a]">
                    {vp.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Webcam Feed Image Filters */}
            <div className="bg-[#100f16] border border-[#262433] rounded-xl p-3.5">
              <div className="text-[11px] font-bold text-[#d8b4fe] uppercase tracking-wider mb-3">
                WEBCAM FEED IMAGE FILTERS
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
                {filterControls.map((fc) => {
                  const val = filters[fc.key];
                  return (
                    <div key={fc.key}>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-gray-400 font-semibold">
                          {fc.label}
                        </span>
                        <span className="text-white font-mono">
                          {val}
                          {fc.suffix}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={fc.min}
                        max={fc.max}
                        value={val}
                        onChange={(e) =>
                          updateFilter(fc.key, Number(e.target.value))
                        }
                        style={{
                          background: sliderBackground(val, fc.min, fc.max),
                        }}
                        className="w-full konv-range"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-3 py-1.5 rounded-lg bg-[#191822] hover:bg-gray-800 border border-[#262433] text-[10px] font-bold text-gray-300 uppercase tracking-wider transition cursor-pointer"
                >
                  RESET FILTER DEFAULTS
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 3: ACTIVE CAPTURE MODE */}
      <section className="bg-[#191822]/70 border border-[#262433] rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold tracking-wider text-gray-400 uppercase">
              ACTIVE CAPTURE MODE
            </h2>
            {isSimulating && (
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-[#d8b4fe]">
                <Loader2 className="w-3 h-3 animate-spin" />
                SIMULATING...
              </span>
            )}
          </div>
          <span className="text-[11px] text-gray-500">
            Aktifkan toggle di bawah untuk membuka mode GIF, Boomerang &amp;
            Video
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {modeCards.map((m) => {
            const isEnabled = config.modesEnabled[m.id];
            const isActive = config.activeMode === m.id;
            const Icon = m.icon;

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectActiveMode(m.id)}
                className={`relative p-3.5 rounded-xl flex flex-col items-center justify-center gap-1.5 transition ${
                  !isEnabled
                    ? "border border-[#262433] bg-[#100f16]/40 opacity-45 cursor-not-allowed"
                    : isActive
                      ? "border-2 border-[#a753d8] bg-gradient-to-r from-[#c654ab]/15 via-[#a753d8]/15 to-[#8d52fd]/15 shadow-[0_2px_8px_rgba(141,82,253,0.14)] cursor-pointer"
                      : "border border-[#a753d8]/30 bg-[#100f16] hover:border-[#a753d8]/70 cursor-pointer"
                }`}
              >
                {m.id !== "photo" && (
                  <span
                    className={`absolute top-2 right-2 text-[9px] font-bold px-1.5 py-0.5 rounded ${
                      isEnabled
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                        : "bg-gray-800 text-gray-400"
                    }`}
                  >
                    {isEnabled ? "ON" : "OFF"}
                  </span>
                )}
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                    isEnabled && isActive
                      ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-white shadow-sm"
                      : "bg-gray-800 text-gray-400"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div
                  className={`text-xs font-extrabold tracking-wider ${
                    isEnabled && isActive ? "text-white" : "text-gray-300"
                  }`}
                >
                  {m.label}
                </div>
                <div
                  className={`text-[10px] ${
                    isEnabled && isActive ? "text-[#d8b4fe]" : "text-gray-500"
                  }`}
                >
                  {m.sub}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 4: ACCORDION SETTINGS (PHOTO, GIF, BOOMERANG, VIDEO) */}
      <div className="space-y-3">
        {(["photo", "gif", "boomerang", "video"] as const).map((mode) => {
          const enabled = config.modesEnabled[mode];
          const isOpen = accordions[mode];
          const title =
            mode === "video" ? "VIDEO / 360 SETTINGS" : `${mode.toUpperCase()} SETTINGS`;

          return (
            <div
              key={mode}
              className="bg-[#191822]/70 border border-[#262433] rounded-xl overflow-hidden"
            >
              <div className="p-3.5 flex items-center justify-between bg-[#100f16]/50">
                <button
                  type="button"
                  onClick={() => toggleAccordion(mode)}
                  className="flex items-center gap-2 text-xs font-bold text-white uppercase tracking-wider cursor-pointer"
                >
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-[#d8b4fe] transition-transform" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-gray-400 transition-transform" />
                  )}
                  <span className={isOpen ? "text-white" : "text-gray-300"}>
                    {title}
                  </span>
                </button>

                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] font-bold ${
                      enabled ? "text-[#d8b4fe]" : "text-gray-500"
                    }`}
                  >
                    {enabled ? "ON" : "OFF"}
                  </span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => toggleCaptureMode(mode, e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-gray-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-[#c654ab] peer-checked:via-[#a753d8] peer-checked:to-[#8d52fd]" />
                  </label>
                </div>
              </div>

              {isOpen && (
                <div className="p-4 border-t border-[#262433] space-y-4">
                  {mode === "photo" && (
                    <>
                      <div>
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="text-gray-300">
                            Before photo 1 (Countdown Awal)
                          </span>
                          <span className="text-[#d8b4fe] font-bold font-mono">
                            {config.photoSettings.before1} sec
                          </span>
                        </div>
                        <input
                          type="range"
                          min={2}
                          max={15}
                          value={config.photoSettings.before1}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              photoSettings: {
                                ...p.photoSettings,
                                before1: Number(e.target.value),
                              },
                            }))
                          }
                          style={{
                            background: sliderBackground(
                              config.photoSettings.before1,
                              2,
                              15
                            ),
                          }}
                          className="w-full konv-range"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="text-gray-300">
                            Other photos (Countdown Foto Berikutnya)
                          </span>
                          <span className="text-[#d8b4fe] font-bold font-mono">
                            {config.photoSettings.beforeOther} sec
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={10}
                          value={config.photoSettings.beforeOther}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              photoSettings: {
                                ...p.photoSettings,
                                beforeOther: Number(e.target.value),
                              },
                            }))
                          }
                          style={{
                            background: sliderBackground(
                              config.photoSettings.beforeOther,
                              1,
                              10
                            ),
                          }}
                          className="w-full konv-range"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-1 text-xs border-t border-[#262433]/60">
                        <span className="text-gray-300 font-medium">
                          Overlay PNG Status
                        </span>
                        {overlayUrl ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-emerald-300 font-mono">
                              Active ({activeSlotCount} Slot)
                            </span>
                            {onClearOverlay && (
                              <button
                                type="button"
                                onClick={onClearOverlay}
                                title="Hapus Overlay"
                                className="p-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={openTemplateModal}
                            className="text-[11px] text-[#d8b4fe] hover:text-white underline cursor-pointer"
                          >
                            Pilih Template / Atur di Output &amp; Overlay (PNG)
                          </button>
                        )}
                      </div>
                    </>
                  )}

                  {mode === "gif" && (
                    <>
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-gray-300">
                            Jumlah Frame Burst GIF
                          </span>
                          <span className="text-[#d8b4fe] font-mono font-bold">
                            {config.gifSettings.photosToCapture} Frames
                          </span>
                        </div>
                        <input
                          type="range"
                          min={3}
                          max={10}
                          value={config.gifSettings.photosToCapture}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              gifSettings: {
                                ...p.gifSettings,
                                photosToCapture: Number(e.target.value),
                              },
                            }))
                          }
                          style={{
                            background: sliderBackground(
                              config.gifSettings.photosToCapture,
                              3,
                              10
                            ),
                          }}
                          className="w-full konv-range"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-gray-300">
                            Kecepatan Animasi (Interval)
                          </span>
                          <span className="text-[#d8b4fe] font-mono font-bold">
                            {config.gifSettings.delay} ms
                          </span>
                        </div>
                        <input
                          type="range"
                          min={100}
                          max={600}
                          step={50}
                          value={config.gifSettings.delay}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              gifSettings: {
                                ...p.gifSettings,
                                delay: Number(e.target.value),
                              },
                            }))
                          }
                          style={{
                            background: sliderBackground(
                              config.gifSettings.delay,
                              100,
                              600
                            ),
                          }}
                          className="w-full konv-range"
                        />
                      </div>
                    </>
                  )}

                  {mode === "boomerang" && (
                    <>
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-gray-300">
                            Durasi Rekam Boomerang
                          </span>
                          <span className="text-[#d8b4fe] font-mono font-bold">
                            {config.boomSettings.duration.toFixed(1)} sec
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={4}
                          step={0.5}
                          value={config.boomSettings.duration}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              boomSettings: {
                                ...p.boomSettings,
                                duration: Number(e.target.value),
                              },
                            }))
                          }
                          style={{
                            background: sliderBackground(
                              config.boomSettings.duration,
                              1,
                              4
                            ),
                          }}
                          className="w-full konv-range"
                        />
                      </div>
                      <p className="text-[11px] text-gray-400">
                        Merekam gerakan singkat dan memutarnya maju-mundur
                        secara otomatis.
                      </p>
                    </>
                  )}

                  {mode === "video" && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        {(["video", "360"] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() =>
                              setConfig((p) => ({
                                ...p,
                                videoSettings: { ...p.videoSettings, type: t },
                              }))
                            }
                            className={`py-2 rounded-lg text-xs font-bold uppercase border transition cursor-pointer ${
                              config.videoSettings.type === t
                                ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] border-[#a753d8] text-white"
                                : "bg-[#100f16] border-[#262433] text-gray-400 hover:text-white"
                            }`}
                          >
                            {t === "360" ? "360 Booth" : "Standard Video"}
                          </button>
                        ))}
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-gray-300">
                            Durasi Video Clip
                          </span>
                          <span className="text-[#d8b4fe] font-mono font-bold">
                            {config.videoSettings.duration} sec
                          </span>
                        </div>
                        <input
                          type="range"
                          min={3}
                          max={15}
                          value={config.videoSettings.duration}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              videoSettings: {
                                ...p.videoSettings,
                                duration: Number(e.target.value),
                              },
                            }))
                          }
                          style={{
                            background: sliderBackground(
                              config.videoSettings.duration,
                              3,
                              15
                            ),
                          }}
                          className="w-full konv-range"
                        />
                      </div>
                      <p className="text-[11px] text-gray-400">
                        Merekam klip video HD dengan audio/filter langsung dari
                        kamera terpilih.
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* MODAL: CHOOSE TEMPLATE */}
      {isTemplateModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsTemplateModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="bg-[#13121a] border border-[#a753d8]/40 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-5 text-center border-b border-[#262433] relative">
              <button
                type="button"
                onClick={() => setIsTemplateModalOpen(false)}
                className="absolute right-4 top-4 w-8 h-8 rounded-full bg-[#100f16] hover:bg-gray-800 text-gray-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-widest bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] bg-clip-text text-transparent uppercase">
                CHOOSE TEMPLATE
              </h2>
              <p className="text-xs text-gray-400 tracking-wider uppercase mt-1">
                SELECT YOUR TEMPLATE SCREEN (JUMLAH KOTAK TAG KAMERA MENENTUKAN
                JUMLAH COUNTDOWN)
              </p>
            </div>

            <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {/* Custom Overlays milik Event */}
              {customOverlays.map((item) => {
                const selectionKey = `custom:${item.id}`;
                const isSelected = tempTemplateSelectionId === selectionKey;
                const slotCount = item.photoSlots?.length ?? 0;

                return (
                  <button
                    key={selectionKey}
                    type="button"
                    onClick={() => setTempTemplateSelectionId(selectionKey)}
                    className={`relative rounded-xl p-2.5 border-2 transition cursor-pointer flex flex-col justify-between text-left bg-[#100f16] ${
                      isSelected
                        ? "border-[#a753d8] shadow-[0_2px_10px_rgba(141,82,253,0.18)] scale-[1.02]"
                        : "border-[#262433] hover:border-gray-600"
                    }`}
                  >
                    <div className="relative w-full aspect-[2/3] rounded-lg overflow-hidden mb-2 bg-zinc-900 shadow-inner">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.url}
                        alt={item.name}
                        className="w-full h-full object-contain"
                      />
                      {item.photoSlots?.map((slot, idx) => (
                        <div
                          key={slot.slotIndex ?? idx}
                          style={{
                            left: `${slot.x}%`,
                            top: `${slot.y}%`,
                            width: `${slot.width}%`,
                            height: `${slot.height}%`,
                            transform: slot.rotation
                              ? `rotate(${slot.rotation}deg)`
                              : undefined,
                          }}
                          className="absolute bg-[#a753d8]/25 border border-[#d8b4fe]/80 text-white font-extrabold text-xs flex items-center justify-center"
                        >
                          {idx + 1}
                        </div>
                      ))}
                      {isSelected && (
                        <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-white flex items-center justify-center shadow-md">
                          <Check className="w-3.5 h-3.5" />
                        </div>
                      )}
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-[8px] font-bold uppercase text-emerald-300 border border-emerald-500/40">
                        CUSTOM
                      </span>
                    </div>
                    <div className="w-full">
                      <div className="text-[11px] font-extrabold text-white truncate">
                        {item.name}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-gray-400 mt-0.5">
                        <span className="truncate">
                          {item.dimensions || "PNG"}
                        </span>
                        <span className="text-[#d8b4fe] font-bold shrink-0">
                          {slotCount > 0 ? `${slotCount} Kotak` : "Auto"}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* Built-in Studio Templates */}
              {BUILTIN_SCREEN_TEMPLATES.map((tpl) => {
                const selectionKey = `builtin:${tpl.id}`;
                const isSelected = tempTemplateSelectionId === selectionKey;

                return (
                  <button
                    key={selectionKey}
                    type="button"
                    onClick={() => setTempTemplateSelectionId(selectionKey)}
                    className={`relative rounded-xl p-2.5 border-2 transition cursor-pointer flex flex-col justify-between text-left bg-[#100f16] ${
                      isSelected
                        ? "border-[#a753d8] shadow-[0_2px_10px_rgba(141,82,253,0.18)] scale-[1.02]"
                        : "border-[#262433] hover:border-gray-600"
                    }`}
                  >
                    <div
                      className="relative w-full aspect-[2/3] rounded-lg overflow-hidden mb-2 shadow-inner"
                      style={{ backgroundColor: tpl.bgColor }}
                    >
                      {tpl.slots.map((slot) => (
                        <div
                          key={slot.id}
                          style={{
                            left: `${slot.x * 100}%`,
                            top: `${slot.y * 100}%`,
                            width: `${slot.w * 100}%`,
                            height: `${slot.h * 100}%`,
                            transform: `rotate(${slot.rot}deg)`,
                          }}
                          className="absolute bg-stone-300/85 text-gray-900 font-extrabold text-xs flex items-center justify-center shadow-sm border border-white/40"
                        >
                          {slot.id}
                        </div>
                      ))}
                      {isSelected && (
                        <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-white flex items-center justify-center shadow-md">
                          <Check className="w-3.5 h-3.5" />
                        </div>
                      )}
                      <div className="absolute bottom-2 inset-x-0 text-center text-[9px] italic text-amber-200 drop-shadow">
                        {tpl.footerLabel}
                      </div>
                    </div>
                    <div className="w-full">
                      <div className="text-[11px] font-extrabold text-white truncate">
                        {tpl.name}
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-gray-400 mt-0.5">
                        <span>{tpl.dimensions}</span>
                        <span className="text-[#d8b4fe] font-bold">
                          {tpl.slots.length} Kotak
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="p-4 border-t border-[#262433] bg-[#100f16]/80 flex justify-center">
              <button
                type="button"
                onClick={handleConfirmTemplate}
                className="px-8 py-3 rounded-xl bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] hover:opacity-90 text-white font-bold text-xs tracking-widest uppercase shadow-[0_2px_8px_rgba(141,82,253,0.14)] flex items-center gap-2 transition cursor-pointer"
              >
                <span>CONFIRM TEMPLATE</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
