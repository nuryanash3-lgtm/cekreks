"use client";

import React, { useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Film,
  Globe,
  ImagePlus,
  Info,
  Loader2,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { useEventSettingsSave } from "@/components/event/EventSettingsContext";
import { uploadEventMediaToR2 } from "@/lib/client-media-upload";
import {
  type AutoSaveFormat,
  DEFAULT_GUEST_DOWNLOAD_CONFIG,
  type GuestDownloadConfig,
  type ResultActionPlacement,
  type ResultBoxSize,
  type ResultInsidePosition,
} from "@/lib/event-settings-types";

interface GuestDownloadProps {
  eventCode?: string;
  config: GuestDownloadConfig;
  setConfig: React.Dispatch<React.SetStateAction<GuestDownloadConfig>>;
}

const DIMMER_OPTIONS = [0, 20, 40, 60, 80, 100] as const;
const BOX_SIZE_OPTIONS: ResultBoxSize[] = [75, 85, 95, 100];

const BG_TEMPLATES = [
  { id: "tpl-hex", label: "Hexagon Dark" },
  { id: "tpl-cybercar", label: "Cyber Street" },
  { id: "tpl-bluecrystal", label: "Blue Crystal" },
  { id: "tpl-purplefracture", label: "Neon Fracture" },
  { id: "tpl-darkprism", label: "Dark Prism" },
  { id: "tpl-waterfall", label: "Mystic Cascade" },
  { id: "tpl-magmacrack", label: "Purple Cracks" },
  { id: "tpl-starrynight", label: "Starry Cosmos" },
];

export default function GuestDownload({
  eventCode,
  config,
  setConfig,
}: GuestDownloadProps) {
  const saveCtx = useEventSettingsSave();
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);
  const [formatModalOpen, setFormatModalOpen] = useState<boolean>(false);
  const [chromeModalOpen, setChromeModalOpen] = useState<boolean>(false);
  const [isUploadingBg, setIsUploadingBg] = useState<"image" | "video" | null>(
    null
  );

  const fileInputImageRef = useRef<HTMLInputElement>(null);
  const fileInputVideoRef = useRef<HTMLInputElement>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const update = (patch: Partial<GuestDownloadConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const insertVariable = (variableText: string) => {
    update({
      filePattern: config.filePattern
        ? `${config.filePattern}_${variableText}`
        : variableText,
    });
    showToast(`Variabel ${variableText} ditambahkan`);
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "image" | "video"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const maxSize = type === "image" ? 2 * 1024 * 1024 : 8 * 1024 * 1024;
    if (file.size > maxSize) {
      showToast(
        `Ukuran file melebihi batas maksimal (${type === "image" ? "2MB" : "8MB"})`,
        "error"
      );
      return;
    }

    if (!eventCode) {
      const objectUrl = URL.createObjectURL(file);
      update({
        customBgUrl: objectUrl,
        customBgType: type,
        customBgName: file.name,
      });
      showToast(
        `${type === "image" ? "Gambar" : "Video"} latar berhasil diterapkan!`
      );
      return;
    }

    setIsUploadingBg(type);
    try {
      const uploaded = await uploadEventMediaToR2({
        eventCode,
        file,
        fileName: file.name,
        mimeType: file.type,
        kind: type,
        usage: "guest-bg",
      });
      const url = uploaded.media?.url;
      if (!url) throw new Error("URL media tidak ditemukan.");

      update({
        customBgUrl: url,
        customBgType: type,
        customBgName: file.name,
      });
      showToast(
        `${type === "image" ? "Gambar" : "Video"} latar berhasil diunggah!`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal mengunggah background media.",
        "error"
      );
    } finally {
      setIsUploadingBg(null);
    }
  };

  const removeGuestBackground = () => {
    update({
      customBgUrl: "",
      customBgType: null,
      customBgName: "",
      bgClass: "bg-black",
    });
    showToast("Latar belakang video/gambar dihapus");
  };

  const resetToDefaults = () => {
    setConfig((prev) => ({
      ...DEFAULT_GUEST_DOWNLOAD_CONFIG,
      ...(prev.driveShare ? { driveShare: prev.driveShare } : {}),
    }));
    showToast("Pengaturan Result Screen & Guest Download dikembalikan ke default");
  };

  const copyChromeUrl = async () => {
    try {
      await navigator.clipboard.writeText("chrome://settings/downloads");
      showToast("URL chrome://settings/downloads berhasil disalin!");
      setChromeModalOpen(false);
    } catch {
      showToast("Salin manual URL: chrome://settings/downloads");
    }
  };

  const activePillClass =
    "bg-[#8b35ff]/25 border-purple-500 text-white shadow-[0_0_12px_rgba(139,53,255,0.35)]";
  const inactivePillClass =
    "bg-[#130d22] border-white/10 text-zinc-300 hover:border-white/30 hover:text-white";

  return (
    <div className="space-y-7 max-w-2xl mx-auto pb-8">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
          <div
            className={`pointer-events-auto flex items-center gap-2.5 bg-[#16161f]/95 backdrop-blur-md border px-4 py-3 rounded-xl shadow-2xl text-xs font-medium ${
              toastMessage.type === "error"
                ? "border-red-500/70 text-red-200"
                : "border-purple-500/70 text-purple-100"
            }`}
          >
            {toastMessage.type === "error" ? (
              <Info className="w-4 h-4 text-red-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-purple-400 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
        </div>
      )}

      {/* Format Info Modal */}
      {formatModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-[#13131a] border border-purple-500/40 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-purple-400">
                <Info className="w-5 h-5" />
                <h3 className="text-sm tracking-wider uppercase font-bold">
                  File Name Pattern Variables
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFormatModalOpen(false)}
                className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-zinc-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 mb-5">
              {[
                { tag: "[EventName]", desc: "Nama acara aktif" },
                { tag: "[Nama]", desc: "Nama tamu" },
                { tag: "[Date]", desc: "YYYY-MM-DD" },
                { tag: "[SessionID]", desc: "ID unik sesi" },
              ].map((v) => (
                <button
                  key={v.tag}
                  type="button"
                  onClick={() => insertVariable(v.tag)}
                  className="text-left px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-purple-500 text-xs font-mono text-purple-300 cursor-pointer"
                >
                  {v.tag}
                  <span className="block text-[10px] [font-family:Arial,Helvetica,sans-serif] text-zinc-500">
                    {v.desc}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setFormatModalOpen(false)}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Chrome Download Settings Modal */}
      {chromeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-[#13131a] border border-blue-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-blue-400">
                <Globe className="w-5 h-5" />
                <h3 className="text-sm font-bold tracking-wider text-white uppercase">
                  CHROME DOWNLOAD SETTINGS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setChromeModalOpen(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Untuk mengaktifkan fitur <strong>Auto Save Image to PC</strong> tanpa
              pop-up konfirmasi penyimpanan setiap kali foto selesai diproses,
              pastikan pengaturan Chrome Anda diatur sebagai berikut:
            </p>
            <div className="bg-[#0b061a] border border-white/10 rounded-xl p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">URL Pengaturan:</span>
                <code className="text-purple-300 bg-purple-950/50 px-2 py-0.5 rounded">
                  chrome://settings/downloads
                </code>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Ask where to save each file:</span>
                <span className="text-rose-400 font-bold">MATIKAN (OFF)</span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => void copyChromeUrl()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Salin URL Pengaturan</span>
              </button>
              <button
                type="button"
                onClick={() => setChromeModalOpen(false)}
                className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header Intro + Reset */}
      <div className="border-b border-white/10 pb-4 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs text-zinc-400">
            Configure the Result Screen (Screen Sharing) &amp; Guest QR Download Page.
          </p>
        </div>
        <button
          type="button"
          onClick={resetToDefaults}
          className="text-xs text-zinc-400 hover:text-purple-300 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {/* ================================================================= */}
      {/* SECTION A: RESULT SCREEN & SCREEN SHARING SETTINGS                */}
      {/* ================================================================= */}
      <div className="space-y-6">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-full border-2 border-purple-500 flex items-center justify-center text-purple-400 shadow-[0_0_10px_rgba(168,85,247,0.35)]">
            <Check className="w-3.5 h-3.5 stroke-[3]" />
          </div>
          <h2 className="text-sm font-bold tracking-wider uppercase text-white">
            RESULT SCREEN SETTINGS
          </h2>
        </div>

        {/* Background Media & Dimmer Card */}
        <div className="bg-[#130d22] border border-white/10 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => fileInputImageRef.current?.click()}
                title="Klik untuk ganti background image"
                className="w-9 h-9 rounded-lg bg-purple-950/60 border border-purple-500/40 flex items-center justify-center text-purple-400 hover:bg-purple-600 hover:text-white transition-all cursor-pointer shrink-0"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h3 className="text-xs font-bold tracking-wider text-white uppercase">
                  BACKGROUND MEDIA (IMAGE &amp; VIDEO LOOP)
                </h3>
                <p className="text-[11px] text-zinc-400 truncate">
                  {config.customBgUrl
                    ? `${config.customBgType === "video" ? "Video" : "Image"}: ${config.customBgName || "Custom Media"}`
                    : `Template: ${
                        BG_TEMPLATES.find((t) => t.id === config.bgClass)?.label ||
                        config.bgClass
                      }`}
                </p>
              </div>
            </div>
          </div>

          {/* Background Dimmer Overlay */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-purple-400 uppercase">
                BACKGROUND DIMMER OVERLAY
              </span>
              <span className="text-xs font-bold text-white">
                {config.resultDimmer}%
              </span>
            </div>

            <div className="grid grid-cols-6 gap-1.5">
              {DIMMER_OPTIONS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => update({ resultDimmer: val })}
                  className={`py-2 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                    config.resultDimmer === val
                      ? activePillClass
                      : "bg-[#0b061a] border-white/10 text-zinc-300 hover:border-white/30"
                  }`}
                >
                  {val}%
                </button>
              ))}
            </div>

            <p className="text-[11px] text-zinc-500">
              Controls how dark the background overlay is (0% is fully clear).
            </p>
          </div>
        </div>

        {/* Result Box Size */}
        <div className="space-y-2.5">
          <label className="block text-[11px] font-bold tracking-wider text-zinc-400 uppercase">
            RESULT BOX SIZE
          </label>
          <div className="grid grid-cols-4 gap-2">
            {BOX_SIZE_OPTIONS.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => update({ resultBoxSize: size })}
                className={`py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  config.resultBoxSize === size
                    ? activePillClass
                    : inactivePillClass
                }`}
              >
                {size}%
              </button>
            ))}
          </div>
        </div>

        {/* Action Buttons Placement */}
        <div className="space-y-2.5">
          <label className="block text-[11px] font-bold tracking-wider text-zinc-400 uppercase">
            ACTION BUTTONS PLACEMENT
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                { value: "inside", label: "INSIDE BOX" },
                { value: "below", label: "BELOW BOX" },
              ] as { value: ResultActionPlacement; label: string }[]
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => update({ actionPlacement: opt.value })}
                className={`py-2.5 rounded-xl border text-xs font-bold tracking-wide transition-all cursor-pointer ${
                  config.actionPlacement === opt.value
                    ? activePillClass
                    : inactivePillClass
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Inside Box Position */}
        <div
          className={`space-y-2.5 transition-opacity ${
            config.actionPlacement === "below"
              ? "opacity-40 pointer-events-none"
              : "opacity-100"
          }`}
        >
          <label className="block text-[11px] font-bold tracking-wider text-zinc-400 uppercase">
            INSIDE BOX POSITION
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: "bottom", label: "BOTTOM" },
                { value: "right", label: "RIGHT SIDE" },
                { value: "top", label: "TOP" },
              ] as { value: ResultInsidePosition; label: string }[]
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => update({ insidePosition: opt.value })}
                className={`py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  config.insidePosition === opt.value
                    ? activePillClass
                    : inactivePillClass
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Action Buttons Visibility */}
        <div className="space-y-3 pt-1">
          <div>
            <h3 className="text-[11px] font-bold tracking-wider text-zinc-300 uppercase">
              ACTION BUTTONS VISIBILITY
            </h3>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Toggle to show/hide specific buttons specifically on the result screen.
            </p>
          </div>

          {/* Regenerate Button */}
          <label className="flex items-center gap-3.5 bg-[#130d22] border border-white/10 hover:border-purple-500/40 rounded-xl p-3.5 cursor-pointer transition-colors">
            <input
              type="checkbox"
              checked={config.showRegenerateBtn}
              onChange={(e) => update({ showRegenerateBtn: e.target.checked })}
              className="w-4 h-4 rounded accent-purple-600 cursor-pointer"
            />
            <span className="text-xs font-bold tracking-wider text-white uppercase">
              REGENERATE BUTTON
            </span>
          </label>

          {config.showRegenerateBtn && (
            <div className="bg-[#130d22] border border-white/10 rounded-xl p-4 space-y-2">
              <label
                htmlFor="maxRegenInput"
                className="block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase"
              >
                MAX REGENERATE COUNT (0 = UNLIMITED)
              </label>
              <input
                id="maxRegenInput"
                type="number"
                min={0}
                max={99}
                value={config.maxRegenerateCount}
                onChange={(e) =>
                  update({
                    maxRegenerateCount: Math.max(
                      0,
                      Math.min(99, Number(e.target.value) || 0)
                    ),
                  })
                }
                className="w-full bg-[#0b061a] border border-white/10 focus:border-purple-500 focus:outline-none rounded-lg px-3.5 py-2.5 text-sm font-semibold text-white"
              />
            </div>
          )}

          {/* Print Button */}
          <label className="flex items-center gap-3.5 bg-[#130d22] border border-white/10 hover:border-purple-500/40 rounded-xl p-3.5 cursor-pointer transition-colors">
            <input
              type="checkbox"
              checked={config.showPrintBtn}
              onChange={(e) => update({ showPrintBtn: e.target.checked })}
              className="w-4 h-4 rounded accent-purple-600 cursor-pointer"
            />
            <span className="text-xs font-bold tracking-wider text-white uppercase">
              PRINT BUTTON
            </span>
          </label>

          {config.showPrintBtn && (
            <div className="bg-[#130d22] border border-white/10 rounded-xl p-4 space-y-4">
              <label className="flex items-start gap-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.printOriginalPhoto}
                  onChange={(e) =>
                    update({ printOriginalPhoto: e.target.checked })
                  }
                  className="w-4 h-4 rounded accent-purple-600 mt-0.5 cursor-pointer"
                />
                <div>
                  <span className="block text-xs font-bold tracking-wider text-white uppercase">
                    PRINT ORIGINAL PHOTO
                  </span>
                  <span className="block text-[11px] text-zinc-400 mt-1 leading-relaxed">
                    When guest views the original photo (&quot;View Original&quot;),
                    clicking Print will print the original capture photo instead of
                    the result photo.
                  </span>
                </div>
              </label>

              <div className="border-t border-white/10 pt-3.5">
                <label className="flex items-center gap-3.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.autoReturnAfterPrint}
                    onChange={(e) =>
                      update({ autoReturnAfterPrint: e.target.checked })
                    }
                    className="w-4 h-4 rounded accent-purple-600 cursor-pointer"
                  />
                  <span className="text-xs font-bold tracking-wider text-white uppercase">
                    AUTO RETURN AFTER PRINT
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* Generate Video Button */}
          <label className="flex items-center gap-3.5 bg-[#130d22] border border-white/10 hover:border-purple-500/40 rounded-xl p-3.5 cursor-pointer transition-colors">
            <input
              type="checkbox"
              checked={config.showVideoBtn}
              onChange={(e) => update({ showVideoBtn: e.target.checked })}
              className="w-4 h-4 rounded accent-purple-600 cursor-pointer"
            />
            <span className="text-xs font-bold tracking-wider text-white uppercase">
              GENERATE VIDEO BUTTON
            </span>
          </label>

          {/* Original Image Button */}
          <label className="flex items-center gap-3.5 bg-[#130d22] border border-white/10 hover:border-purple-500/40 rounded-xl p-3.5 cursor-pointer transition-colors">
            <input
              type="checkbox"
              checked={config.showOriginalBtn}
              onChange={(e) => update({ showOriginalBtn: e.target.checked })}
              className="w-4 h-4 rounded accent-purple-600 cursor-pointer"
            />
            <span className="text-xs font-bold tracking-wider text-white uppercase">
              ORIGINAL IMAGE BUTTON
            </span>
          </label>

          {/* Download Button */}
          <label className="flex items-center gap-3.5 bg-[#130d22] border border-white/10 hover:border-purple-500/40 rounded-xl p-3.5 cursor-pointer transition-colors">
            <input
              type="checkbox"
              checked={config.showDownloadBtn}
              onChange={(e) => update({ showDownloadBtn: e.target.checked })}
              className="w-4 h-4 rounded accent-purple-600 cursor-pointer"
            />
            <span className="text-xs font-bold tracking-wider text-white uppercase">
              DOWNLOAD BUTTON
            </span>
          </label>

          {/* Share Button */}
          <label className="flex items-center gap-3.5 bg-[#130d22] border border-white/10 hover:border-purple-500/40 rounded-xl p-3.5 cursor-pointer transition-colors">
            <input
              type="checkbox"
              checked={config.showShareBtn}
              onChange={(e) => update({ showShareBtn: e.target.checked })}
              className="w-4 h-4 rounded accent-purple-600 cursor-pointer"
            />
            <span className="text-xs font-bold tracking-wider text-white uppercase">
              SHARE BUTTON
            </span>
          </label>

          {/* QR Code */}
          <label className="flex items-center gap-3.5 bg-[#130d22] border border-white/10 hover:border-purple-500/40 rounded-xl p-3.5 cursor-pointer transition-colors">
            <input
              type="checkbox"
              checked={config.showQrCode}
              onChange={(e) => update({ showQrCode: e.target.checked })}
              className="w-4 h-4 rounded accent-purple-600 cursor-pointer"
            />
            <span className="text-xs font-bold tracking-wider text-white uppercase">
              QR CODE
            </span>
          </label>
        </div>

        {/* Auto Process Settings */}
        <div className="space-y-3 pt-2 border-t border-white/10">
          <h3 className="text-xs font-bold tracking-wider text-zinc-200 uppercase">
            Auto Process Settings
          </h3>

          <label className="flex items-center gap-3.5 bg-[#130d22] border border-white/10 hover:border-purple-500/40 rounded-xl p-3.5 cursor-pointer transition-colors">
            <input
              type="checkbox"
              checked={config.autoSaveToPc}
              onChange={(e) => update({ autoSaveToPc: e.target.checked })}
              className="w-4 h-4 rounded accent-purple-600 cursor-pointer"
            />
            <span className="text-xs font-bold tracking-wider text-white uppercase">
              AUTO SAVE IMAGE TO PC
            </span>
          </label>

          <p className="text-[11px] text-zinc-500 leading-relaxed">
            If enabled, the image will automatically download to the local PC when
            the result screen appears.
          </p>

          <div className="bg-[#130d22] border border-white/10 rounded-xl p-3.5 flex items-center gap-4">
            <span className="text-xs font-bold tracking-wider text-white uppercase">
              FORMAT
            </span>
            <select
              value={config.autoSaveFormat}
              onChange={(e) =>
                update({ autoSaveFormat: e.target.value as AutoSaveFormat })
              }
              className="bg-[#0b061a] border border-white/15 hover:border-purple-500 rounded-lg px-3.5 py-1.5 text-xs font-bold text-white focus:outline-none cursor-pointer"
            >
              <option value="JPG">JPG</option>
              <option value="PNG">PNG</option>
              <option value="WEBP">WEBP</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setChromeModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#130d22] hover:bg-[#1e1538] border border-blue-500/30 hover:border-blue-400 text-blue-300 text-xs font-bold tracking-wider uppercase transition-all cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>CHROME DOWNLOAD SETTINGS</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* SECTION B: GUEST QR DOWNLOAD PAGE & BACKGROUND TEMPLATES          */}
      {/* ================================================================= */}
      <div className="space-y-5 pt-4 border-t border-white/10">
        <h2 className="text-xs font-bold tracking-wider uppercase text-purple-300">
          GUEST QR PAGE &amp; BACKGROUND TEMPLATES
        </h2>

        {/* Background Templates */}
        <div className="space-y-3">
          <label className="block text-xs font-semibold text-zinc-400 uppercase">
            BACKGROUND TEMPLATES
          </label>
          <div className="grid grid-cols-4 gap-2">
            {BG_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() =>
                  update({
                    customBgUrl: "",
                    customBgType: null,
                    customBgName: "",
                    bgClass: tpl.id,
                  })
                }
                className={`h-12 rounded-lg border transition cursor-pointer relative overflow-hidden ${tpl.id} ${
                  !config.customBgUrl && config.bgClass === tpl.id
                    ? "border-purple-500 shadow-[0_0_12px_rgba(168,85,247,0.45)]"
                    : "border-white/10"
                }`}
              >
                <span className="relative z-10 text-[10px] font-semibold text-white bg-black/55 px-1.5 py-0.5 rounded">
                  {tpl.label}
                </span>
              </button>
            ))}
          </div>

          <input
            ref={fileInputImageRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => void handleFileUpload(e, "image")}
          />
          <input
            ref={fileInputVideoRef}
            type="file"
            accept="video/mp4,video/webm"
            className="hidden"
            onChange={(e) => void handleFileUpload(e, "video")}
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={isUploadingBg !== null}
              onClick={() => fileInputImageRef.current?.click()}
              className="flex-1 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {isUploadingBg === "image" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImagePlus className="w-3.5 h-3.5" />
              )}
              <span>UPLOAD IMAGE</span>
            </button>
            <button
              type="button"
              disabled={isUploadingBg !== null}
              onClick={() => fileInputVideoRef.current?.click()}
              className="flex-1 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {isUploadingBg === "video" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Film className="w-3.5 h-3.5" />
              )}
              <span>UPLOAD VIDEO</span>
            </button>
          </div>
          <button
            type="button"
            onClick={removeGuestBackground}
            className="w-full py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 rounded-xl text-xs font-bold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 inline mr-1" /> REMOVE BACKGROUND
          </button>
        </div>

        {/* Page Header Text */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-zinc-400 uppercase">
            PAGE HEADER TEXT
          </label>
          <input
            type="text"
            value={config.headerText}
            onChange={(e) => update({ headerText: e.target.value })}
            className="w-full bg-[#130d22] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:border-purple-500 outline-none"
          />
        </div>

        {/* Sub-Text */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-zinc-400 uppercase">
            SUB-TEXT / INSTRUCTION
          </label>
          <input
            type="text"
            value={config.subText}
            onChange={(e) => update({ subText: e.target.value })}
            className="w-full bg-[#130d22] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:border-purple-500 outline-none"
          />
        </div>

        {/* Welcome Popup Card */}
        <div className="bg-[#130d22] border border-white/10 rounded-2xl p-4 space-y-4">
          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={config.welcomeEnabled}
              onChange={(e) => update({ welcomeEnabled: e.target.checked })}
              className="w-4 h-4 rounded accent-purple-600 mt-0.5 cursor-pointer"
            />
            <div>
              <label className="text-xs font-semibold text-white cursor-pointer">
                Enable Welcome Popup Message
              </label>
              <p className="text-[11px] text-zinc-400">
                Show a popup message that guests must acknowledge before viewing their
                photos.
              </p>
            </div>
          </div>
          {config.welcomeEnabled && (
            <div className="space-y-3 pt-2">
              <textarea
                rows={2}
                value={config.popupMessage}
                onChange={(e) => update({ popupMessage: e.target.value })}
                className="w-full bg-[#0b061a] border border-white/10 rounded-xl p-3 text-xs text-white focus:border-purple-500 outline-none"
              />
              <input
                type="text"
                value={config.popupButtonText}
                onChange={(e) => update({ popupButtonText: e.target.value })}
                className="w-full bg-[#0b061a] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:border-purple-500 outline-none"
              />
            </div>
          )}
        </div>

        {/* File Name Pattern */}
        <div className="space-y-2">
          <div className="flex justify-between">
            <label className="block text-xs font-semibold text-zinc-400 uppercase">
              FILE NAME PATTERN
            </label>
            <button
              type="button"
              onClick={() => setFormatModalOpen(true)}
              className="text-xs text-purple-400 hover:underline cursor-pointer"
            >
              Format Info
            </button>
          </div>
          <input
            type="text"
            value={config.filePattern}
            onChange={(e) => update({ filePattern: e.target.value })}
            placeholder="e.g. [EventName]_[Nama]"
            className="w-full bg-[#130d22] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:border-purple-500 outline-none"
          />
        </div>

        {/* Enable Original Photo (Mobile Page) */}
        <div className="bg-[#130d22] border border-white/10 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <h4 className="text-xs font-bold text-white uppercase">
              ENABLE ORIGINAL PHOTO
            </h4>
            <p className="text-[11px] text-zinc-400">
              Allow guests to view and download original unedited photo.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              update({ originalPhotoEnabled: !config.originalPhotoEnabled })
            }
            className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
              config.originalPhotoEnabled ? "bg-purple-600" : "bg-zinc-700"
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
                config.originalPhotoEnabled ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Button Texts */}
        <div className="grid grid-cols-2 gap-3">
          <input
            type="text"
            value={config.dlPhotoText}
            onChange={(e) => update({ dlPhotoText: e.target.value })}
            className="bg-[#130d22] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:border-purple-500 outline-none"
          />
          <input
            type="text"
            value={config.dlVideoText}
            onChange={(e) => update({ dlVideoText: e.target.value })}
            className="bg-[#130d22] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:border-purple-500 outline-none"
          />
        </div>

        {/* Layout Style */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => update({ layoutStyle: "neon" })}
            className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
              config.layoutStyle === "neon"
                ? "bg-purple-600 text-white"
                : "bg-white/5 text-zinc-400"
            }`}
          >
            NEON GLOW
          </button>
          <button
            type="button"
            onClick={() => update({ layoutStyle: "minimal" })}
            className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
              config.layoutStyle === "minimal"
                ? "bg-purple-600 text-white"
                : "bg-white/5 text-zinc-400"
            }`}
          >
            MINIMAL
          </button>
        </div>
      </div>

      {/* Save Button */}
      <button
        type="button"
        disabled={saveCtx?.isSaving}
        onClick={() => {
          if (saveCtx) {
            void saveCtx.triggerSave();
          } else {
            showToast("Pengaturan Guest Download diperbarui!");
          }
        }}
        className="w-full py-3 rounded-xl bg-gradient-to-r from-[#9d4edd] to-[#7b2cbf] hover:opacity-95 disabled:opacity-60 text-white font-bold text-xs uppercase tracking-wider shadow-[0_0_20px_rgba(157,78,221,0.35)] flex items-center justify-center gap-2 cursor-pointer"
      >
        {saveCtx?.isSaving ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Save className="w-4 h-4" />
        )}
        <span>{saveCtx?.isSaving ? "SAVING..." : "SAVE SETTINGS"}</span>
      </button>
    </div>
  );
}
