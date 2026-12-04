"use client";

import React, { useState } from "react";
import {
  Camera,
  ChevronDown,
  Images,
  Infinity as InfinityIcon,
  Loader2,
  Monitor,
  Play,
  RotateCcw,
  Sliders,
  Smartphone,
  Square,
  Trash2,
  Video,
} from "lucide-react";
import {
  type CaptureMode,
  DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  type KonvensionalAspectRatio,
  type KonvensionalRotation,
  type ScreenKonvensionalConfig,
} from "@/lib/event-settings-types";

interface ScreenEditorProps {
  config: ScreenKonvensionalConfig;
  setConfig: React.Dispatch<React.SetStateAction<ScreenKonvensionalConfig>>;
  isSimulating: boolean;
  onStartSimulation: () => void;
  onCancelSimulation: () => void;
  overlayUrl?: string;
  onClearOverlay?: () => void;
}

export default function ScreenEditor({
  config,
  setConfig,
  isSimulating,
  onStartSimulation,
  onCancelSimulation,
  overlayUrl = "",
  onClearOverlay,
}: ScreenEditorProps) {
  const [accordions, setAccordions] = useState<Record<CaptureMode, boolean>>({
    photo: true,
    gif: false,
    boomerang: false,
    video: false,
  });

  const updateField = <K extends keyof ScreenKonvensionalConfig>(
    key: K,
    value: ScreenKonvensionalConfig[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const toggleCaptureMode = (mode: CaptureMode, enabled: boolean) => {
    setConfig((prev) => {
      const nextModes = { ...prev.modesEnabled, [mode]: enabled };
      let nextActive = prev.activeMode;
      if (!enabled && prev.activeMode === mode) {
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
    setAccordions((prev) => ({ ...prev, [mode]: enabled }));
  };

  const toggleAccordion = (mode: CaptureMode) => {
    if (!config.modesEnabled[mode]) return;
    setAccordions((prev) => ({ ...prev, [mode]: !prev[mode] }));
  };

  const handleReset = () => {
    onCancelSimulation();
    setConfig({
      ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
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
  };

  const captureToggles = [
    {
      key: "showLive",
      label: "Show live view",
      desc: "Display video preview during countdown",
    },
    {
      key: "cropLive",
      label: "Crop live view",
      desc: "Match template aspect ratio",
    },
    {
      key: "mirrorLive",
      label: "Mirror live view",
      desc: "Mirror guest movement",
    },
    {
      key: "autoTrigger",
      label: "Auto trigger camera",
      desc: "Capture photo at end of countdown",
    },
    {
      key: "flashWhite",
      label: "Flash screen white",
      desc: "White flash before capture",
    },
    {
      key: "cancelBtn",
      label: "Cancel button",
      desc: "Show cancel button during capture",
    },
  ] as const;

  const modeCards = [
    { id: "photo", icon: Camera, label: "Photo", sub: "Instant print" },
    { id: "gif", icon: Images, label: "GIF", sub: "Animated" },
    { id: "boomerang", icon: InfinityIcon, label: "Boomerang", sub: "Mini video" },
    { id: "video", icon: Video, label: "Video", sub: "Clip" },
  ] as const;

  return (
    <div className="space-y-6 pb-8">
      {/* Header Toolbar */}
      <div className="bg-[#130d22] border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xs font-bold tracking-wider text-purple-400 uppercase">
            Conventional Capture Screen
          </h2>
          <p className="text-[11px] text-gray-400 mt-0.5">
            Atur tampilan kamera, countdown, thumbnail, dan mode pengambilan gambar.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isSimulating ? (
            <button
              type="button"
              onClick={onCancelSimulation}
              className="flex items-center gap-1.5 bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-bold uppercase tracking-wider px-4 py-2 rounded-xl shadow transition cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop Test</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartSimulation}
              className="flex items-center gap-1.5 bg-[#8b35ff] hover:bg-purple-600 text-white text-xs font-bold uppercase tracking-wider px-4 py-2 rounded-xl shadow-[0_0_15px_rgba(139,53,255,0.4)] transition cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Test Capture</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleReset}
            title="Reset ke pengaturan default"
            className="flex items-center gap-1.5 bg-[#09090b] hover:bg-white/10 text-gray-300 hover:text-white text-xs font-semibold px-3 py-2 rounded-xl border border-white/10 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Layout & Display Framing */}
      <div className="bg-[#130d22] border border-white/10 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-purple-400" />
          <h3 className="text-xs font-bold tracking-wider text-white uppercase">
            SCREEN LAYOUT &amp; ORIENTATION
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
              ASPECT RATIO
            </label>
            <select
              value={config.aspectRatio}
              onChange={(e) =>
                updateField("aspectRatio", e.target.value as KonvensionalAspectRatio)
              }
              className="w-full bg-[#09090b] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-gray-200 focus:outline-none focus:border-[#8b35ff]"
            >
              <option value="9:16" className="bg-[#130d22]">
                9:16 (Vertical Booth)
              </option>
              <option value="3:4" className="bg-[#130d22]">
                3:4 (Standard Photo)
              </option>
              <option value="1:1" className="bg-[#130d22]">
                1:1 (Square)
              </option>
              <option value="16:9" className="bg-[#130d22]">
                16:9 (Widescreen)
              </option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
              ORIENTATION
            </label>
            <div className="grid grid-cols-2 gap-2 bg-[#09090b] border border-white/10 rounded-xl p-1">
              <button
                type="button"
                onClick={() => updateField("orientation", "portrait")}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  config.orientation === "portrait"
                    ? "bg-[#8b35ff] text-white shadow"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Portrait
              </button>
              <button
                type="button"
                onClick={() => updateField("orientation", "landscape")}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  config.orientation === "landscape"
                    ? "bg-[#8b35ff] text-white shadow"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Landscape
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Capture Screen Settings */}
      <div className="bg-[#130d22] border border-white/10 rounded-2xl p-5 space-y-4">
        <h3 className="text-xs font-bold tracking-wider text-white uppercase">
          CAPTURE SCREEN SETTINGS
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {captureToggles.map((item) => {
            const enabled = config[item.key];
            return (
              <div
                key={item.key}
                className="bg-[#09090b] border border-white/10 rounded-xl p-3.5 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-bold text-gray-100 uppercase">
                    {item.label}
                  </div>
                  <div className="text-[10px] text-gray-400 mt-0.5">{item.desc}</div>
                </div>
                <button
                  type="button"
                  onClick={() => updateField(item.key, !enabled)}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                    enabled ? "bg-[#8b35ff]" : "bg-gray-700"
                  }`}
                >
                  <div
                    className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                      enabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
              LIVE VIEW ROTATION
            </label>
            <select
              value={config.rotation}
              onChange={(e) =>
                updateField("rotation", e.target.value as KonvensionalRotation)
              }
              className="w-full bg-[#09090b] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-gray-200 focus:outline-none focus:border-[#8b35ff]"
            >
              <option value="0" className="bg-[#130d22]">
                0 degrees
              </option>
              <option value="90" className="bg-[#130d22]">
                90 degrees
              </option>
              <option value="180" className="bg-[#130d22]">
                180 degrees
              </option>
              <option value="270" className="bg-[#130d22]">
                270 degrees
              </option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
              COUNTDOWN COLOR
            </label>
            <div className="flex items-center gap-2.5 bg-[#09090b] border border-white/10 rounded-xl px-3 py-2">
              <input
                type="color"
                value={config.countdownColor}
                onChange={(e) => updateField("countdownColor", e.target.value)}
                className="w-7 h-6 rounded cursor-pointer bg-transparent border-0"
              />
              <span className="text-xs font-mono text-gray-200 uppercase">
                {config.countdownColor}
              </span>
            </div>
          </div>
        </div>

        {/* Photo Thumbnails */}
        <div className="bg-[#09090b] border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-white uppercase">
                PHOTO THUMBNAILS
              </div>
              <div className="text-[10px] text-gray-400">
                Tampilkan slot thumbnail foto di layar capture
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateField("thumbnails", !config.thumbnails)}
              className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                config.thumbnails ? "bg-[#8b35ff]" : "bg-gray-700"
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                  config.thumbnails ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {config.thumbnails && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              {(["bottom", "top"] as const).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => updateField("thumbPos", pos)}
                  className={`py-2 rounded-lg text-xs font-bold uppercase tracking-wider border transition cursor-pointer ${
                    config.thumbPos === pos
                      ? "bg-[#8b35ff] border-purple-400 text-white"
                      : "bg-[#130d22] border-white/10 text-gray-400 hover:text-white"
                  }`}
                >
                  {pos === "bottom" ? "Position: Bottom" : "Position: Top"}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Active Capture Mode */}
      <div className="bg-[#130d22] border border-white/10 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold tracking-wider text-white uppercase">
            ACTIVE CAPTURE MODE
          </h3>
          {isSimulating && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-purple-300">
              <Loader2 className="w-3 h-3 animate-spin" />
              SIMULATING...
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {modeCards.map((m) => {
            const enabled = config.modesEnabled[m.id];
            const isActive = config.activeMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={!enabled}
                onClick={() => enabled && updateField("activeMode", m.id)}
                className={`flex flex-col items-center p-3.5 rounded-xl border transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  isActive && enabled
                    ? "bg-[#8b35ff]/20 border-purple-400 text-white shadow-[0_0_15px_rgba(139,53,255,0.3)]"
                    : "bg-[#09090b] border-white/10 text-gray-400 hover:text-white hover:bg-white/5"
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center mb-2 ${
                    isActive && enabled
                      ? "bg-[#8b35ff] text-white"
                      : "bg-white/10 text-gray-300"
                  }`}
                >
                  <m.icon className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider">
                  {m.label}
                </span>
                <span className="text-[10px] text-gray-400 mt-0.5">{m.sub}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode Accordions */}
      <div className="space-y-3">
        {(["photo", "gif", "boomerang", "video"] as const).map((mode) => {
          const enabled = config.modesEnabled[mode];
          const isOpen = accordions[mode] && enabled;
          const label = mode === "video" ? "VIDEO / 360" : mode.toUpperCase();

          return (
            <div
              key={mode}
              className="bg-[#130d22] border border-white/10 rounded-2xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleAccordion(mode)}
                  className="flex items-center gap-2 text-left cursor-pointer flex-1"
                >
                  <ChevronDown
                    className={`w-4 h-4 text-purple-400 transition-transform ${
                      isOpen ? "" : "-rotate-90"
                    }`}
                  />
                  <span className="text-xs font-bold uppercase tracking-wider text-white">
                    {label} SETTINGS
                  </span>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-[10px] font-mono font-bold uppercase ${
                      enabled ? "text-purple-400" : "text-gray-500"
                    }`}
                  >
                    {enabled ? "ON" : "OFF"}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleCaptureMode(mode, !enabled)}
                    className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                      enabled ? "bg-[#8b35ff]" : "bg-gray-700"
                    }`}
                  >
                    <div
                      className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                        enabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="space-y-3.5 pt-3 border-t border-white/10">
                  {mode === "photo" && (
                    <>
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-300 font-medium">
                            Before photo 1
                          </span>
                          <span className="font-mono text-purple-300 font-bold">
                            {config.photoSettings.before1} sec
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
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
                          className="w-full accent-[#8b35ff] bg-gray-700 h-2 rounded-lg cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-300 font-medium">
                            Other photos
                          </span>
                          <span className="font-mono text-purple-300 font-bold">
                            {config.photoSettings.beforeOther} sec
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={15}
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
                          className="w-full accent-[#8b35ff] bg-gray-700 h-2 rounded-lg cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="text-gray-300 font-medium">
                          Overlay PNG Status
                        </span>
                        {overlayUrl ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-emerald-300 font-mono">
                              Active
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
                          <span className="text-[11px] text-gray-500">
                            Atur di menu Output &amp; Overlay (PNG)
                          </span>
                        )}
                      </div>
                    </>
                  )}

                  {mode === "gif" && (
                    <>
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-300 font-medium">
                            Countdown before 1st photo
                          </span>
                          <span className="font-mono text-purple-300 font-bold">
                            {config.gifSettings.before1} sec
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={15}
                          value={config.gifSettings.before1}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              gifSettings: {
                                ...p.gifSettings,
                                before1: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-full accent-[#8b35ff] bg-gray-700 h-2 rounded-lg cursor-pointer"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-300 font-medium">
                            Photos to capture
                          </span>
                          <span className="font-mono text-purple-300 font-bold">
                            {config.gifSettings.photosToCapture} shots
                          </span>
                        </div>
                        <input
                          type="range"
                          min={2}
                          max={8}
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
                          className="w-full accent-[#8b35ff] bg-gray-700 h-2 rounded-lg cursor-pointer"
                        />
                      </div>
                    </>
                  )}

                  {mode === "boomerang" && (
                    <>
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-300 font-medium">Countdown</span>
                          <span className="font-mono text-purple-300 font-bold">
                            {config.boomSettings.countdown} sec
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={15}
                          value={config.boomSettings.countdown}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              boomSettings: {
                                ...p.boomSettings,
                                countdown: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-full accent-[#8b35ff] bg-gray-700 h-2 rounded-lg cursor-pointer"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-300 font-medium">Duration</span>
                          <span className="font-mono text-purple-300 font-bold">
                            {config.boomSettings.duration} sec
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={10}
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
                          className="w-full accent-[#8b35ff] bg-gray-700 h-2 rounded-lg cursor-pointer"
                        />
                      </div>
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
                                ? "bg-[#8b35ff] border-purple-400 text-white"
                                : "bg-[#09090b] border-white/10 text-gray-400 hover:text-white"
                            }`}
                          >
                            {t === "360" ? "360 Booth" : "Standard Video"}
                          </button>
                        ))}
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-300 font-medium">Countdown</span>
                          <span className="font-mono text-purple-300 font-bold">
                            {config.videoSettings.countdown1} sec
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={15}
                          value={config.videoSettings.countdown1}
                          onChange={(e) =>
                            setConfig((p) => ({
                              ...p,
                              videoSettings: {
                                ...p.videoSettings,
                                countdown1: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-full accent-[#8b35ff] bg-gray-700 h-2 rounded-lg cursor-pointer"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-300 font-medium">
                            Recording Duration
                          </span>
                          <span className="font-mono text-purple-300 font-bold">
                            {config.videoSettings.duration} sec
                          </span>
                        </div>
                        <input
                          type="range"
                          min={3}
                          max={60}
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
                          className="w-full accent-[#8b35ff] bg-gray-700 h-2 rounded-lg cursor-pointer"
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
