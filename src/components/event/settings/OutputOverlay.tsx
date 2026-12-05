"use client";

import { useState, useRef, useEffect, useSyncExternalStore } from "react";
import {
  Wand2,
  Sparkles,
  CheckCircle2,
  Grid,
  X,
  Trash2,
  Check,
  Loader2,
  AlertCircle,
} from "lucide-react";
import ModalOverlayEditor from "./ModalOverlayEditor";
import {
  DEFAULT_EVENT_OUTPUT_CONFIG,
  type DeletedEventMediaResponse,
  getOutputRatioPreset,
  OUTPUT_ASPECT_RATIOS,
  type OutputAspectRatioPreset,
  type OutputOverlayTemplateItem,
} from "@/lib/event-settings-types";
import { dataUrlToBlob, uploadEventImageToR2 } from "@/lib/client-media-upload";

interface OverlayAlbumItem {
  id: string;
  name: string;
  dimensions: string;
  dataUrl: string;
  source: "upload" | "editor";
}

interface OutputOverlayProps {
  eventCode?: string;
  selectedRatio?: string;
  overlayUrl?: string;
  overlayInfo?: { name: string; dimensions: string };
  customOverlays?: OutputOverlayTemplateItem[];
  isSavingRatio?: boolean;
  ratioSaveStatus?: { type: "success" | "error"; message: string } | null;
  onOverlayApplied?: (url: string, name: string, dimensions: string) => void;
  onCustomOverlaysChange?: (items: OutputOverlayTemplateItem[]) => void;
  onRatioChange?: (ratio: string, width: number, height: number) => void;
}

const OVERLAY_ALBUM_STORAGE_KEY = "cekreks_overlay_template_album_v2";
const EMPTY_OVERLAYS: OverlayAlbumItem[] = [];
const overlayAlbumListeners = new Set<() => void>();
let cachedRawOverlayAlbum: string | null = null;
let cachedParsedOverlayAlbum: OverlayAlbumItem[] = EMPTY_OVERLAYS;

function subscribeOverlayAlbum(callback: () => void): () => void {
  overlayAlbumListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === OVERLAY_ALBUM_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    overlayAlbumListeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getOverlayAlbumSnapshot(): OverlayAlbumItem[] {
  try {
    const raw = window.localStorage.getItem(OVERLAY_ALBUM_STORAGE_KEY);
    if (raw === cachedRawOverlayAlbum) {
      return cachedParsedOverlayAlbum;
    }
    cachedRawOverlayAlbum = raw;
    if (!raw) {
      cachedParsedOverlayAlbum = EMPTY_OVERLAYS;
      return cachedParsedOverlayAlbum;
    }
    const parsed = JSON.parse(raw) as Array<
      Omit<Partial<OverlayAlbumItem>, "source"> & {
        isBuiltin?: boolean;
        source?: string;
      }
    >;
    if (!Array.isArray(parsed)) {
      cachedParsedOverlayAlbum = EMPTY_OVERLAYS;
      return cachedParsedOverlayAlbum;
    }
    cachedParsedOverlayAlbum = parsed
      .filter(
        (item) =>
          Boolean(item) &&
          typeof item.id === "string" &&
          typeof item.dataUrl === "string" &&
          !item.isBuiltin &&
          item.source !== "builtin"
      )
      .map((item) => ({
        id: item.id as string,
        name: item.name || "overlay_template.png",
        dimensions: item.dimensions || "",
        dataUrl: item.dataUrl as string,
        source: item.source === "editor" ? "editor" : "upload",
      }));
    return cachedParsedOverlayAlbum;
  } catch {
    return EMPTY_OVERLAYS;
  }
}

function getOverlayAlbumServerSnapshot(): OverlayAlbumItem[] {
  return EMPTY_OVERLAYS;
}

function writeOverlayAlbumStorage(allItems: OverlayAlbumItem[]): void {
  try {
    const serialized = JSON.stringify(allItems);
    cachedRawOverlayAlbum = serialized;
    cachedParsedOverlayAlbum = allItems;
    window.localStorage.setItem(OVERLAY_ALBUM_STORAGE_KEY, serialized);
  } catch {
    // Abaikan jika kuota localStorage penuh
  }
  overlayAlbumListeners.forEach((listener) => listener());
}

function createOverlayAlbumItem(
  url: string,
  name: string,
  dimensions: string,
  source: "upload" | "editor"
): OutputOverlayTemplateItem {
  return {
    id: `${source}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name || "overlay_template.png",
    dimensions,
    url,
    source,
  };
}

export default function OutputOverlay({
  eventCode = "",
  selectedRatio = DEFAULT_EVENT_OUTPUT_CONFIG.aspectRatio,
  overlayUrl = "",
  overlayInfo = { name: "custom_editor_frame.png", dimensions: "1205x1795 px" },
  customOverlays,
  isSavingRatio = false,
  ratioSaveStatus = null,
  onOverlayApplied,
  onCustomOverlaysChange,
  onRatioChange,
}: OutputOverlayProps) {
  const activePreset: OutputAspectRatioPreset =
    getOutputRatioPreset(selectedRatio) ?? OUTPUT_ASPECT_RATIOS[2];
  const aspectRatio = activePreset.ratio;
  const ratioLabel = activePreset.label;
  const presetWidth = activePreset.width;
  const presetHeight = activePreset.height;

  const [customSizeEnabled, setCustomSizeEnabled] = useState(false);
  const [customWidth, setCustomWidth] = useState<number | null>(null);
  const [customHeight, setCustomHeight] = useState<number | null>(null);

  const outputWidth =
    customSizeEnabled && customWidth !== null ? customWidth : presetWidth;
  const outputHeight =
    customSizeEnabled && customHeight !== null ? customHeight : presetHeight;

  const [mosaicEnabled, setMosaicEnabled] = useState(false);
  const [gridSize, setGridSize] = useState("10x10");

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isAdvancedEditorOpen, setIsAdvancedEditorOpen] = useState(false);
  const [editorText, setEditorText] = useState("ARTBOOTH 2026");

  const [editorColor, setEditorColor] = useState("#8B5CF6");
  const [editorBorderWidth, setEditorBorderWidth] = useState(12);
  const [isUploadingOverlay, setIsUploadingOverlay] = useState(false);
  const [overlayUploadError, setOverlayUploadError] = useState<string | null>(null);
  const [deletingOverlayId, setDeletingOverlayId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const localAlbumSnapshots = useSyncExternalStore(
    subscribeOverlayAlbum,
    getOverlayAlbumSnapshot,
    getOverlayAlbumServerSnapshot
  );

  // Gabungkan daftar overlay dari database (customOverlays) + legacy localStorage jika belum ada di DB
  const savedOverlays: OutputOverlayTemplateItem[] = (() => {
    const dbItems = Array.isArray(customOverlays) ? customOverlays : [];
    const seen = new Set(dbItems.map((i) => i.url));
    const merged: OutputOverlayTemplateItem[] = [...dbItems];
    for (const localItem of localAlbumSnapshots) {
      if (!seen.has(localItem.dataUrl)) {
        seen.add(localItem.dataUrl);
        merged.push({
          id: localItem.id,
          name: localItem.name,
          dimensions: localItem.dimensions,
          url: localItem.dataUrl,
          source: localItem.source,
        });
      }
    }
    return merged;
  })();

  const uploadAndApplyOverlayBlob = async (
    blob: Blob,
    name: string,
    dimensions: string,
    source: "upload" | "editor",
    fallbackDataUrl?: string
  ) => {
    setOverlayUploadError(null);
    const dims = dimensions || `${outputWidth}x${outputHeight} px`;

    if (eventCode) {
      setIsUploadingOverlay(true);
      try {
        const res = await uploadEventImageToR2({
          eventCode,
          file: blob,
          fileName: name || "overlay_template.png",
          mimeType: "image/png",
          usage: "overlay",
          dimensions: dims,
          source,
        });

        const uploadedUrl = res.media?.url;
        if (!uploadedUrl) {
          throw new Error("URL overlay dari Cloudflare R2 tidak tersedia.");
        }

        if (Array.isArray(res.customOverlays) && onCustomOverlaysChange) {
          onCustomOverlaysChange(res.customOverlays);
        } else if (onCustomOverlaysChange) {
          const nextItem =
            res.overlayItem ??
            createOverlayAlbumItem(uploadedUrl, name, dims, source);
          const base = Array.isArray(customOverlays) ? customOverlays : [];
          onCustomOverlaysChange([
            nextItem,
            ...base.filter((item) => item.url !== uploadedUrl),
          ]);
        }

        if (onOverlayApplied) {
          onOverlayApplied(uploadedUrl, name || "overlay_template.png", dims);
        }
        return;
      } catch (err) {
        setOverlayUploadError(
          err instanceof Error
            ? err.message
            : "Gagal mengunggah overlay PNG ke Cloudflare R2."
        );
        return;
      } finally {
        setIsUploadingOverlay(false);
      }
    }

    if (fallbackDataUrl) {
      const newItem = createOverlayAlbumItem(fallbackDataUrl, name, dims, source);
      const customs = localAlbumSnapshots.filter(
        (item) => item.dataUrl !== fallbackDataUrl
      );
      writeOverlayAlbumStorage([
        {
          id: newItem.id,
          name: newItem.name,
          dimensions: newItem.dimensions,
          dataUrl: newItem.url,
          source: newItem.source,
        },
        ...customs,
      ]);
      if (onOverlayApplied) {
        onOverlayApplied(fallbackDataUrl, name, dims);
      }
    }
  };

  const handleSelectAlbumItem = async (item: OutputOverlayTemplateItem) => {
    setOverlayUploadError(null);
    const dims = item.dimensions || `${outputWidth}x${outputHeight} px`;
    if (onOverlayApplied) {
      onOverlayApplied(item.url, item.name, dims);
    }
  };

  const handleDeleteAlbumItem = async (
    e: React.MouseEvent,
    item: OutputOverlayTemplateItem
  ) => {
    e.stopPropagation();
    if (deletingOverlayId) return;
    setOverlayUploadError(null);

    const isRemoteOrManaged =
      item.url.startsWith("https://") || item.url.startsWith("/uploads/events/");

    if (eventCode && isRemoteOrManaged) {
      setDeletingOverlayId(item.id);
      try {
        const res = await fetch(
          `/api/events/${encodeURIComponent(eventCode)}/upload-media`,
          {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: item.url }),
          }
        );
        const data = (await res.json().catch(() => null)) as
          | DeletedEventMediaResponse
          | null;
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || "Gagal menghapus overlay dari R2.");
        }
        if (data.outputConfig && onCustomOverlaysChange) {
          onCustomOverlaysChange(data.outputConfig.customOverlays);
        }
      } catch (err) {
        setOverlayUploadError(
          err instanceof Error ? err.message : "Gagal menghapus overlay."
        );
        setDeletingOverlayId(null);
        return;
      } finally {
        setDeletingOverlayId(null);
      }
    } else {
      const nextLocal = localAlbumSnapshots.filter((x) => x.id !== item.id && x.dataUrl !== item.url);
      writeOverlayAlbumStorage(nextLocal);
      if (onCustomOverlaysChange && Array.isArray(customOverlays)) {
        onCustomOverlaysChange(
          customOverlays.filter((x) => x.id !== item.id && x.url !== item.url)
        );
      }
    }

    if (item.url === overlayUrl && onOverlayApplied) {
      onOverlayApplied("", "", "");
    }
  };

  const handleSelectRatio = (item: OutputAspectRatioPreset) => {
    setCustomWidth(null);
    setCustomHeight(null);

    if (onRatioChange) {
      onRatioChange(item.ratio, item.width, item.height);
    }
  };

  const handlePngUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.type !== "image/png") {
      setOverlayUploadError("Harap unggah file PNG transparan yang valid.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setOverlayUploadError("Ukuran maksimal file PNG overlay adalah 2MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      const img = new Image();
      img.onload = () => {
        const dims = `${img.width}x${img.height} px`;
        void uploadAndApplyOverlayBlob(file, file.name, dims, "upload", dataUrl);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const removeOverlay = () => {
    if (onOverlayApplied) {
      onOverlayApplied("", "", "");
    }
  };

  useEffect(() => {
    if (!isEditorOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isPortrait = outputHeight >= outputWidth;
    canvas.width = isPortrait ? 220 : 320;
    canvas.height = isPortrait ? 330 : 213;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = editorColor;
    ctx.lineWidth = editorBorderWidth;
    ctx.strokeRect(
      editorBorderWidth / 2,
      editorBorderWidth / 2,
      canvas.width - editorBorderWidth,
      canvas.height - editorBorderWidth
    );

    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      editorBorderWidth + 6,
      editorBorderWidth + 6,
      canvas.width - (editorBorderWidth + 6) * 2,
      canvas.height - (editorBorderWidth + 6) * 2
    );

    if (editorText.trim() !== "") {
      const bannerH = 28;
      ctx.fillStyle = editorColor;
      ctx.fillRect(
        editorBorderWidth,
        canvas.height - editorBorderWidth - bannerH,
        canvas.width - editorBorderWidth * 2,
        bannerH
      );

      ctx.fillStyle = editorColor === "#FFFFFF" ? "#08050E" : "#FFFFFF";
      ctx.font = "bold 11px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        editorText.toUpperCase(),
        canvas.width / 2,
        canvas.height - editorBorderWidth - bannerH / 2
      );
    }
  }, [isEditorOpen, editorText, editorColor, editorBorderWidth, outputWidth, outputHeight]);

  const applyGeneratedOverlay = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    const dims = `${outputWidth}x${outputHeight} px`;
    const blob = dataUrlToBlob(dataUrl);
    void uploadAndApplyOverlayBlob(
      blob,
      "custom_editor_frame.png",
      dims,
      "editor",
      dataUrl
    );
    setIsEditorOpen(false);
  };

  const downloadGeneratedPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `artbooth-overlay-${outputWidth}x${outputHeight}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="space-y-6 text-white">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-[11px] font-bold tracking-wider uppercase text-purple-400">
            OUTPUT ASPECT RATIO
          </label>
          {isSavingRatio ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-purple-300">
              <Loader2 className="w-3 h-3 animate-spin" />
              Menyimpan...
            </span>
          ) : ratioSaveStatus ? (
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                ratioSaveStatus.type === "success" ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {ratioSaveStatus.type === "success" ? (
                <CheckCircle2 className="w-3 h-3 shrink-0" />
              ) : (
                <AlertCircle className="w-3 h-3 shrink-0" />
              )}
              {ratioSaveStatus.message}
            </span>
          ) : null}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {OUTPUT_ASPECT_RATIOS.map((item) => {
            const isActive = aspectRatio === item.ratio;
            return (
              <button
                key={item.ratio}
                type="button"
                onClick={() => handleSelectRatio(item)}
                className={`flex flex-col items-center justify-center py-4 px-3 rounded-xl border transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#8b35ff]/30 border-purple-500 shadow-[0_0_15px_rgba(139,53,255,0.35)]"
                    : "bg-[#130d22] hover:bg-white/5 border-white/10"
                }`}
              >
                <span className="text-sm font-bold text-white">{item.ratio}</span>
                <span
                  className={`text-[10px] font-medium mt-1 tracking-wider ${
                    isActive ? "text-purple-200" : "text-gray-400"
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl bg-[#130d22] border border-white/10 p-4 transition-all">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wide">
              ENABLE CUSTOM OUTPUT SIZE
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Fine-tune the final render resolution independently from aspect ratio.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCustomSizeEnabled(!customSizeEnabled)}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 flex items-center cursor-pointer shrink-0 ${
              customSizeEnabled ? "bg-[#8b35ff]" : "bg-gray-700"
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full bg-white shadow transform transition-transform duration-200 ${
                customSizeEnabled ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {customSizeEnabled && (
          <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                Width (px)
              </label>
              <input
                type="number"
                value={outputWidth}
                onChange={(e) => setCustomWidth(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/10 text-sm text-white focus:outline-none focus:border-purple-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
                Height (px)
              </label>
              <input
                type="number"
                value={outputHeight}
                onChange={(e) => setCustomHeight(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/10 text-sm text-white focus:outline-none focus:border-purple-500"
              />
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl bg-[#130d22] border border-white/10 p-4 transition-all">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wide">
              ENABLE MOSAIC PHOTO
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Prints coordinates (e.g. A1, B3) on photos for a physical mosaic board.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMosaicEnabled(!mosaicEnabled)}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-200 flex items-center cursor-pointer shrink-0 ${
              mosaicEnabled ? "bg-[#8b35ff]" : "bg-gray-700"
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full bg-white shadow transform transition-transform duration-200 ${
                mosaicEnabled ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {mosaicEnabled && (
          <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-purple-300">
              <Grid className="w-4 h-4" />
              <span>
                Sample Coordinate Badge:{" "}
                <strong className="text-white bg-purple-600/40 px-2 py-0.5 rounded">
                  {gridSize === "10x10" ? "A1" : gridSize === "15x20" ? "B12" : "C19"}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-[11px] text-gray-400">Grid Size:</label>
              <select
                value={gridSize}
                onChange={(e) => setGridSize(e.target.value)}
                className="px-2.5 py-1 rounded-lg bg-[#09090b] border border-white/10 text-xs text-white focus:outline-none focus:border-purple-500"
              >
                <option value="10x10">10 x 10 (100 Tiles)</option>
                <option value="15x20">15 x 20 (300 Tiles)</option>
                <option value="20x25">20 x 25 (500 Tiles)</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* INFORMASI UKURAN FORMAT OUTPUT */}
      <div className="pt-2 space-y-3 text-xs text-gray-300">
        <p>
          Your current output configuration is{" "}
          <strong className="text-white font-bold">select-by-concept</strong> ({ratioLabel}).
        </p>
        <p className="text-gray-400">Upload a frame with the appropriate size.</p>

        <div className="space-y-2 pt-1">
          <div>
            <p className="font-bold text-white">Digital Photo Size</p>
            <ul className="list-disc list-inside text-gray-400 space-y-0.5 mt-0.5 pl-1">
              <li>Portrait 9:16 = 1080x1920</li>
              <li>Landscape 16:9 = 1920x1080</li>
            </ul>
          </div>

          <div className="pt-1">
            <p className="font-bold text-white">4R Photo Size</p>
            <ul className="list-disc list-inside text-gray-400 space-y-0.5 mt-0.5 pl-1">
              <li>2:3 = 1205 x 1795 px</li>
              <li>3:2 = 1795 x 1205 px</li>
            </ul>
          </div>
        </div>

        <p className="text-amber-400 font-semibold pt-1">
          Ensure the uploaded PNG file matches the output format size.
        </p>
      </div>

      {/* COLUMN BARU DI BAWAH: SCREEN OVERLAY TEMPLATE */}
      <div className="rounded-xl bg-[#0b061a] border border-purple-500/30 p-3.5 shadow-[0_0_20px_rgba(139,53,255,0.12)] space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-wider uppercase text-purple-300">
            SCREEN OVERLAY TEMPLATE
          </span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white/5 text-gray-300 border border-white/10">
            {aspectRatio} • {outputWidth}x{outputHeight} px
          </span>
        </div>

        {overlayUploadError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{overlayUploadError}</span>
          </div>
        )}

        {isUploadingOverlay && (
          <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-3 py-2 text-xs text-purple-200 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>Mengunggah PNG overlay ke Cloudflare R2...</span>
          </div>
        )}

        {savedOverlays.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 bg-[#130d22]/60 py-8 px-4 text-center">
            <p className="text-xs font-medium text-gray-300">
              Belum ada overlay template yang diunggah.
            </p>
            <p className="text-[11px] text-gray-500 mt-1">
              Unggah file PNG transparan atau buat frame baru lewat Overlay Editor di bawah.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {savedOverlays.map((item) => {
              const isSelected = overlayUrl === item.url;

              return (
                <div
                  key={item.id}
                  onClick={() => handleSelectAlbumItem(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectAlbumItem(item);
                    }
                  }}
                  style={{ aspectRatio: `${outputWidth} / ${outputHeight}` }}
                  className={`group relative w-full rounded-lg overflow-hidden border transition-all cursor-pointer bg-[#130d22] ${
                    isSelected
                      ? "border-purple-400 ring-2 ring-purple-500/50"
                      : "border-white/10 hover:border-purple-500/60"
                  }`}
                  title={`${item.name} — Klik untuk pasang sesuai rasio ${aspectRatio}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.url}
                    alt={item.name}
                    className="w-full h-full object-fill"
                  />

                  {isSelected && (
                    <div className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center shadow">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={deletingOverlayId === item.id}
                    onClick={(e) => void handleDeleteAlbumItem(e, item)}
                    className="opacity-0 group-hover:opacity-100 absolute top-1.5 right-1.5 w-6 h-6 rounded bg-black/80 hover:bg-rose-600 text-zinc-200 hover:text-white flex items-center justify-center transition-opacity cursor-pointer disabled:opacity-60"
                    title="Hapus overlay"
                  >
                    {deletingOverlayId === item.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <div className="absolute inset-x-0 bottom-0 px-2 py-1 bg-gradient-to-t from-black/90 via-black/60 to-transparent">
                    <p className="text-[10px] font-medium text-white truncate">{item.name}</p>
                    <p className="text-[9px] text-purple-200/80 truncate">
                      {item.source === "editor" ? "Editor" : "Upload"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {overlayUrl && (
        <div className="flex items-center justify-between p-3 rounded-xl bg-purple-950/40 border border-purple-500/40 text-xs">
          <div className="flex items-center gap-2.5 truncate">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-gray-200 font-medium truncate">{overlayInfo.name}</span>
            <span className="text-[10px] px-2 py-0.5 rounded bg-purple-600/30 text-purple-200 shrink-0">
              {overlayInfo.dimensions}
            </span>
          </div>
          <button
            type="button"
            onClick={removeOverlay}
            className="text-rose-400 hover:text-rose-300 font-semibold px-2 py-1 rounded hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            Remove
          </button>
        </div>
      )}

      <div className="pt-2 flex flex-wrap items-center gap-3">
        <input
          type="file"
          id="png-upload-input"
          accept="image/png"
          className="hidden"
          onChange={handlePngUpload}
        />

        <button
          type="button"
          onClick={() => document.getElementById("png-upload-input")?.click()}
          className="flex-1 sm:flex-none min-w-[200px] flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#130d22] hover:bg-white/5 border border-white/10 hover:border-purple-500/50 text-white text-xs font-bold tracking-wider uppercase transition-all cursor-pointer active:scale-95"
        >
          <Wand2 className="w-4 h-4 text-purple-400" />
          <span>UPLOAD PNG OVERLAY</span>
        </button>

        <button
          type="button"
          onClick={() => setIsAdvancedEditorOpen(true)}
          className="flex-1 sm:flex-none min-w-[200px] flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-purple-950/30 hover:bg-purple-900/40 border border-purple-500/40 hover:border-purple-400 text-purple-300 hover:text-white text-xs font-bold tracking-wider uppercase transition-all cursor-pointer active:scale-95"
        >
          <Sparkles className="w-4 h-4 text-purple-400" />
          <span>OVERLAY EDITOR</span>
        </button>
      </div>

      <ModalOverlayEditor
        isOpen={isAdvancedEditorOpen}
        onClose={() => setIsAdvancedEditorOpen(false)}
        onApply={(dataUrl: string, name: string, dimensions: string) => {
          const blob = dataUrlToBlob(dataUrl);
          void uploadAndApplyOverlayBlob(blob, name, dimensions, "editor", dataUrl);
        }}
        initialWidth={outputWidth}
        initialHeight={outputHeight}
      />

      {isEditorOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#0b061a] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                  PNG Overlay Frame Designer
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
              <div className="flex flex-col items-center justify-center bg-[#070312] border border-white/10 rounded-xl p-4">
                <canvas
                  ref={canvasRef}
                  className="rounded-lg shadow-lg border border-purple-500/30 bg-[#150B24]"
                />
                <span className="text-[10px] text-gray-400 mt-2 font-mono">
                  Target: {outputWidth} x {outputHeight} px ({aspectRatio})
                </span>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-gray-300 uppercase mb-1">
                    Frame Event Text
                  </label>
                  <input
                    type="text"
                    value={editorText}
                    onChange={(e) => setEditorText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#130d22] border border-white/10 text-white focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-300 uppercase mb-1">
                    Border Accent Color
                  </label>
                  <div className="flex items-center gap-2">
                    {["#8B5CF6", "#F59E0B", "#EC4899", "#10B981", "#FFFFFF"].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setEditorColor(hex)}
                        style={{ backgroundColor: hex }}
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                          editorColor === hex ? "border-white scale-110 shadow-lg" : "border-transparent"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-300 uppercase mb-1">
                    Frame Thickness
                  </label>
                  <input
                    type="range"
                    min="4"
                    max="24"
                    value={editorBorderWidth}
                    onChange={(e) => setEditorBorderWidth(Number(e.target.value))}
                    className="w-full accent-purple-500 cursor-pointer"
                  />
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={applyGeneratedOverlay}
                    className="w-full py-2.5 rounded-xl bg-[#8b35ff] hover:bg-purple-500 text-white font-bold uppercase tracking-wider shadow-[0_0_15px_rgba(139,53,255,0.4)] transition-all cursor-pointer"
                  >
                    Apply Frame to Live Preview
                  </button>
                  <button
                    type="button"
                    onClick={downloadGeneratedPng}
                    className="w-full py-2 rounded-xl bg-[#130d22] hover:bg-white/5 border border-white/10 text-gray-300 font-semibold transition-all cursor-pointer"
                  >
                    Download Transparent PNG
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}