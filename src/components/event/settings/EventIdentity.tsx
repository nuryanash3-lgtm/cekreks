"use client";

import { useRef, useState } from "react";
import NextImage from "next/image";
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  Film,
  ImagePlus,
  Info,
  Loader2,
  MousePointerClick,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Type,
  Upload,
  X,
} from "lucide-react";
import {
  type AlignType,
  type ButtonPositionType,
  type ButtonShapeType,
  type ButtonSizeType,
  type ButtonWidthType,
  DEFAULT_EVENT_IDENTITY_CONFIG,
  DEFAULT_VIDEO_TEMPLATES,
  type CustomBackgroundMediaItem,
  type DefaultVideoTemplate,
  type DeletedEventMediaResponse,
  type DescFontType,
  type EventIdentityConfig,
  isDefaultVideoTemplateUrl,
  type LaunchLayoutType,
  type LogoPositionType,
  type PresignedEventMediaResponse,
  type TitleFontType,
  type TitleVPosType,
  type UploadedEventMediaResponse,
} from "@/lib/event-settings-types";

function VideoTemplateThumbnail({ src }: { src: string }) {
  return (
    <video
      src={src}
      loop
      muted
      playsInline
      preload="metadata"
      onLoadedMetadata={(e) => {
        if (e.currentTarget.currentTime === 0) {
          e.currentTarget.currentTime = 0.1;
        }
      }}
      onMouseEnter={(e) => {
        void e.currentTarget.play().catch(() => {});
      }}
      onMouseLeave={(e) => {
        e.currentTarget.pause();
      }}
      className="w-full h-full object-cover"
    />
  );
}

interface EventIdentityProps {
  eventCode?: string;
  eventName: string;
  setEventName: (val: string) => void;
  eventDesc: string;
  setEventDesc: (val: string) => void;
  isLoading?: boolean;
  identityConfig: EventIdentityConfig;
  setIdentityConfig: React.Dispatch<React.SetStateAction<EventIdentityConfig>>;
}

function stepOption<T extends string | number>(
  currentVal: T,
  options: readonly T[],
  delta: number,
  onChange: (next: T) => void
) {
  const idx = options.indexOf(currentVal);
  const nextIdx = idx + delta;
  if (nextIdx >= 0 && nextIdx < options.length) {
    onChange(options[nextIdx]);
  }
}

export default function EventIdentity({
  eventCode = "",
  eventName,
  setEventName,
  eventDesc,
  setEventDesc,
  isLoading = false,
  identityConfig,
  setIdentityConfig,
}: EventIdentityProps) {
  const {
    autoReset,
    autoResetSeconds,
    backgroundType,
    backgroundValue,
    backgroundName,
    customBackgrounds,
    backgroundDimmer,
  } = identityConfig;

  const countdownOptions = [30, 45, 60, 90, 120] as const;

  const [uploadingKind, setUploadingKind] = useState<"image" | "video" | "logo" | null>(null);
  const [deletingUrl, setDeletingUrl] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoLoadError, setLogoLoadError] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const customVideos = customBackgrounds.filter((item) => item.type === "video");
  const customImages = customBackgrounds.filter((item) => item.type === "image");
  const isCustomUploadedActive =
    backgroundType !== "preset" && !isDefaultVideoTemplateUrl(backgroundValue);

  const updateField = <K extends keyof EventIdentityConfig>(
    key: K,
    value: EventIdentityConfig[K]
  ) => {
    setIdentityConfig((prev) => ({ ...prev, [key]: value }));
  };

  const handleHexInput = (
    key:
      | "titleColor"
      | "descColor"
      | "primaryBg"
      | "primaryText"
      | "secondaryBg"
      | "secondaryText",
    raw: string
  ) => {
    const formatted = raw.startsWith("#") ? raw : `#${raw}`;
    if (/^#[0-9A-Fa-f]{0,6}$/.test(formatted)) {
      if (formatted.length === 7) {
        updateField(key, formatted.toLowerCase());
      } else {
        setIdentityConfig((prev) => ({ ...prev, [key]: formatted }));
      }
    }
  };

  const handleSelectTemplate = (tplClass: string) => {
    setIdentityConfig((prev) => ({
      ...prev,
      backgroundType: "preset",
      backgroundValue: tplClass,
      backgroundName: "",
    }));
    setUploadError(null);
    setUploadNotice(null);
  };

  const handleSelectDefaultVideo = (tpl: DefaultVideoTemplate) => {
    setIdentityConfig((prev) => ({
      ...prev,
      backgroundType: "video",
      backgroundValue: tpl.url,
      backgroundName: tpl.label,
    }));
    setUploadError(null);
    setUploadNotice(null);
  };

  const handleResetToDefault = () => {
    setIdentityConfig((prev) => ({
      ...prev,
      backgroundType: DEFAULT_EVENT_IDENTITY_CONFIG.backgroundType,
      backgroundValue: DEFAULT_EVENT_IDENTITY_CONFIG.backgroundValue,
      backgroundName: DEFAULT_EVENT_IDENTITY_CONFIG.backgroundName,
    }));
    setUploadError(null);
    setUploadNotice(null);
  };

  const handleSelectCustomMedia = (item: CustomBackgroundMediaItem) => {
    setIdentityConfig((prev) => ({
      ...prev,
      backgroundType: item.type,
      backgroundValue: item.url,
      backgroundName: item.name,
    }));
    setUploadError(null);
    setUploadNotice(null);
  };

  const handleDeleteCustomMedia = async (item: CustomBackgroundMediaItem) => {
    if (!eventCode || deletingUrl) return;
    setUploadError(null);
    setUploadNotice(null);
    setDeletingUrl(item.url);

    try {
      const res = await fetch(
        `/api/events/${encodeURIComponent(eventCode)}/upload-media`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: item.url }),
        }
      );

      const data = (await res.json().catch(() => null)) as DeletedEventMediaResponse | null;
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Gagal menghapus media.");
      }

      setIdentityConfig((prev) => {
        const nextCustom = data.identityConfig
          ? data.identityConfig.customBackgrounds
          : prev.customBackgrounds.filter((bg) => bg.url !== item.url);
        const resetBg = prev.backgroundValue === item.url;
        return {
          ...prev,
          customBackgrounds: nextCustom,
          ...(resetBg
            ? {
                backgroundType: DEFAULT_EVENT_IDENTITY_CONFIG.backgroundType,
                backgroundValue: DEFAULT_EVENT_IDENTITY_CONFIG.backgroundValue,
                backgroundName: DEFAULT_EVENT_IDENTITY_CONFIG.backgroundName,
              }
            : {}),
        };
      });

      setUploadNotice(`"${item.name}" berhasil dihapus.`);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Gagal menghapus media."
      );
    } finally {
      setDeletingUrl(null);
    }
  };

  const handleMediaUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "video" | "image",
    maxMB: number
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadError(null);
    setUploadNotice(null);

    if (!eventCode) {
      setUploadError("Kode event tidak ditemukan. Muat ulang halaman.");
      return;
    }

    const allowedImageTypes = ["image/png", "image/jpeg", "image/webp"];
    const allowedVideoTypes = ["video/mp4", "video/webm"];
    const mime = file.type.trim().toLowerCase();

    if (type === "image" && !allowedImageTypes.includes(mime)) {
      setUploadError("Format gambar harus PNG, JPG/JPEG, atau WEBP.");
      return;
    }

    if (type === "video" && !allowedVideoTypes.includes(mime)) {
      setUploadError("Format video harus MP4 atau WEBM.");
      return;
    }

    const maxBytes = maxMB * 1024 * 1024;
    if (file.size > maxBytes) {
      setUploadError(`Ukuran maksimal untuk ${type} adalah ${maxMB}MB.`);
      return;
    }

    setUploadingKind(type);
    try {
      const endpoint = `/api/events/${encodeURIComponent(eventCode)}/upload-media`;

      const presignRes = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "presign",
          kind: type,
          mimeType: mime,
          sizeBytes: file.size,
        }),
      });

      const presignData = (await presignRes.json().catch(() => null)) as
        | PresignedEventMediaResponse
        | null;
      if (!presignRes.ok || !presignData?.ok || !presignData.presigned) {
        throw new Error(
          presignData?.error || `Gagal menyiapkan upload ${type}.`
        );
      }

      const { uploadUrl, objectKey, mimeType } = presignData.presigned;

      let r2Res: Response;
      try {
        r2Res = await fetch(uploadUrl, {
          method: "PUT",
          headers: {
            "Content-Type": mimeType,
          },
          body: file,
        });
      } catch {
        throw new Error(
          "Koneksi upload langsung ke Cloudflare R2 gagal. Pastikan aturan CORS (method PUT) sudah aktif di bucket R2."
        );
      }

      if (!r2Res.ok) {
        throw new Error(
          `Upload ke Cloudflare R2 gagal (status ${r2Res.status}).`
        );
      }

      const confirmRes = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          objectKey,
          originalName: file.name,
          kind: type,
        }),
      });

      const data = (await confirmRes.json().catch(() => null)) as
        | UploadedEventMediaResponse
        | null;
      if (!confirmRes.ok || !data?.ok || !data.media) {
        throw new Error(data?.error || `Gagal menyimpan metadata ${type}.`);
      }

      setIdentityConfig((prev) => ({
        ...prev,
        customBackgrounds: Array.isArray(data.customBackgrounds)
          ? data.customBackgrounds
          : data.item
            ? [
                ...prev.customBackgrounds.filter((bg) => bg.url !== data.item!.url),
                data.item,
              ]
            : prev.customBackgrounds,
        backgroundType: data.media!.backgroundType,
        backgroundValue: data.media!.url,
        backgroundName: data.media!.originalName || data.media!.fileName,
      }));
      setUploadNotice(
        `Berhasil ditambahkan ke template (${data.media.originalName}). Klik Save di kanan atas untuk mengaktifkan sebagai background event.`
      );
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : `Gagal mengunggah ${type}.`
      );
    } finally {
      setUploadingKind(null);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setLogoError(null);
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    const mime = file.type.trim().toLowerCase();
    if (!allowed.includes(mime)) {
      setLogoError("Format logo harus PNG, JPG/JPEG, atau WEBP.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError("Ukuran logo maksimal 2MB.");
      return;
    }

    const readAsDataUrlFallback = () =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") resolve(reader.result);
          else reject(new Error("Gagal membaca file logo."));
        };
        reader.onerror = () => reject(new Error("Gagal membaca file logo."));
        reader.readAsDataURL(file);
      });

    setUploadingKind("logo");
    try {
      if (eventCode) {
        const endpoint = `/api/events/${encodeURIComponent(eventCode)}/upload-media`;
        const presignRes = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "presign",
            kind: "image",
            usage: "logo",
            mimeType: mime,
            sizeBytes: file.size,
          }),
        });

        if (presignRes.ok) {
          const presignData = (await presignRes.json().catch(() => null)) as
            | PresignedEventMediaResponse
            | null;
          if (presignData?.ok && presignData.presigned) {
            const r2Res = await fetch(presignData.presigned.uploadUrl, {
              method: "PUT",
              headers: { "Content-Type": presignData.presigned.mimeType },
              body: file,
            });
            if (r2Res.ok) {
              const confirmRes = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "confirm",
                  objectKey: presignData.presigned.objectKey,
                  originalName: file.name,
                  kind: "image",
                  usage: "logo",
                }),
              });
              const data = (await confirmRes.json().catch(() => null)) as
                | UploadedEventMediaResponse
                | null;
              if (confirmRes.ok && data?.ok && data.media?.url) {
                setLogoLoadError(false);
                updateField("logoUrl", data.media.url);
                return;
              }
            }
          }
        }
      }

      const dataUrl = await readAsDataUrlFallback();
      setLogoLoadError(false);
      updateField("logoUrl", dataUrl);
    } catch (err) {
      setLogoError(
        err instanceof Error ? err.message : "Gagal mengunggah file logo."
      );
    } finally {
      setUploadingKind(null);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* 1. EVENT IDENTITY INPUTS */}
      <div>
        <h2 className="text-xs font-bold tracking-wider text-[#d8b4fe] uppercase mb-4">
          Event Identity
        </h2>

        <div className="mb-4">
          <label className="block text-[11px] font-bold tracking-wider text-gray-400 uppercase mb-2">
            Event Name
          </label>
          <input
            type="text"
            value={eventName}
            disabled={isLoading}
            placeholder={isLoading ? "Memuat nama event..." : "Masukkan nama event"}
            onChange={(e) => setEventName(e.target.value)}
            className="w-full bg-[#130d22] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#a753d8] transition-colors disabled:opacity-60"
          />
        </div>

        <div className="mb-6">
          <label className="block text-[11px] font-bold tracking-wider text-gray-400 uppercase mb-2">
            Event Description
          </label>
          <input
            type="text"
            value={eventDesc}
            disabled={isLoading}
            placeholder={isLoading ? "Memuat deskripsi event..." : "Masukkan deskripsi event"}
            onChange={(e) => setEventDesc(e.target.value)}
            className="w-full bg-[#130d22] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#a753d8] transition-colors disabled:opacity-60"
          />
        </div>
      </div>

      {/* 2. INACTIVITY AUTO-RESET */}
      <div className="bg-[#130d22] border border-white/10 rounded-2xl p-5 flex items-center justify-between">
        <div className="flex items-start space-x-3">
          <Info className="w-5 h-5 text-[#d8b4fe] mt-0.5 shrink-0" />
          <div>
            <h3 className="text-sm font-bold text-white">INACTIVITY AUTO-RESET</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Automatically return to the start screen when guests abandon an unfinished session.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => updateField("autoReset", !autoReset)}
          className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
            autoReset ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd]" : "bg-gray-700"
          }`}
        >
          <div
            className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
              autoReset ? "translate-x-6" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {/* Countdown Duration */}
      <div
        className={`space-y-4 transition-all ${
          !autoReset ? "opacity-40 pointer-events-none" : ""
        }`}
      >
        <div className="flex justify-between items-center mb-3">
          <label className="text-[11px] font-bold tracking-wider text-gray-400 uppercase">
            Auto-Reset Countdown Duration
          </label>
          <span className="bg-[#a753d8]/20 text-[#d8b4fe] border border-[#a753d8]/35 px-3 py-1 rounded-full text-xs font-bold">
            {autoResetSeconds} Seconds
          </span>
        </div>

        <input
          type="range"
          min="15"
          max="120"
          value={autoResetSeconds}
          onChange={(e) => updateField("autoResetSeconds", Number(e.target.value))}
          className="w-full accent-[#a753d8] bg-gray-700 h-2 rounded-lg cursor-pointer mb-3"
        />

        <div className="grid grid-cols-5 gap-3">
          {countdownOptions.map((opt) => {
            const isActive = autoResetSeconds === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => updateField("autoResetSeconds", opt)}
                className={`py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  isActive
                    ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] border-[#a753d8] text-white shadow-[0_2px_8px_rgba(141,82,253,0.14)]"
                    : "bg-[#130d22] border-white/10 text-gray-400 hover:text-white hover:bg-white/5"
                }`}
              >
                {opt}s
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. BACKGROUND (APPLIES TO DISPLAY) */}
      <div className="bg-[#130d22] border border-white/10 rounded-2xl p-5 space-y-4">
        <h3 className="font-bold text-xs tracking-wider text-white uppercase">
          BACKGROUND (APPLIES TO DISPLAY)
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* VIDEO TEMPLATES */}
          <div className="bg-[#09090b] border border-white/10 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                VIDEO TEMPLATES
              </span>
              <span className="text-[10px] text-[#d8b4fe] font-mono">LOOP MP4</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {DEFAULT_VIDEO_TEMPLATES.map((tpl) => {
                const isSelected =
                  backgroundType === "video" && backgroundValue === tpl.url;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectDefaultVideo(tpl)}
                    title={tpl.label}
                    className={`group relative aspect-video rounded-lg overflow-hidden border-2 transition-all cursor-pointer bg-black ${
                      isSelected
                        ? "border-[#a753d8] ring-2 ring-[#a753d8]/45"
                        : "border-white/10 hover:border-white/30"
                    }`}
                  >
                    <VideoTemplateThumbnail src={tpl.url} />
                    <span className="absolute bottom-1 left-1 bg-black/75 px-1.5 py-0.5 rounded text-[8px] font-medium text-gray-200">
                      {tpl.label}
                    </span>
                    <span className="absolute bottom-1 right-1 bg-black/70 px-1.5 py-0.5 rounded text-[9px] font-mono text-white flex items-center gap-1">
                      <Play className="w-2.5 h-2.5 fill-current" /> VID
                    </span>
                  </button>
                );
              })}

              {customVideos.map((item) => {
                const isSelected =
                  backgroundType === "video" && backgroundValue === item.url;
                const isDeleting = deletingUrl === item.url;
                return (
                  <div
                    key={item.id}
                    className={`group relative aspect-video rounded-lg overflow-hidden border-2 transition-all bg-black ${
                      isSelected
                        ? "border-[#a753d8] ring-2 ring-[#a753d8]/45"
                        : "border-white/10 hover:border-white/30"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectCustomMedia(item)}
                      title={item.name}
                      className="w-full h-full block cursor-pointer"
                    >
                      <VideoTemplateThumbnail src={item.url} />
                      <span className="absolute bottom-1 left-1 max-w-[65%] truncate bg-black/75 px-1.5 py-0.5 rounded text-[8px] font-medium text-gray-200">
                        {item.name}
                      </span>
                      <span className="absolute bottom-1 right-1 bg-black/70 px-1.5 py-0.5 rounded text-[9px] font-mono text-white flex items-center gap-1">
                        <Play className="w-2.5 h-2.5 fill-current" /> VID
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(deletingUrl)}
                      onClick={() => void handleDeleteCustomMedia(item)}
                      title={`Hapus ${item.name}`}
                      aria-label={`Hapus ${item.name}`}
                      className="absolute top-1.5 right-1.5 z-10 p-1.5 rounded-md bg-black/75 hover:bg-rose-600 disabled:opacity-50 text-rose-300 hover:text-white border border-white/15 transition cursor-pointer"
                    >
                      {isDeleting ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* IMAGE TEMPLATES */}
          <div className="bg-[#09090b] border border-white/10 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                IMAGE TEMPLATES
              </span>
              <span className="text-[10px] text-gray-500 font-mono">STATIC HD</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: "tpl-blue-crystal", cls: "tpl-blue-crystal" },
                { id: "tpl-neon-poly", cls: "tpl-neon-poly" },
                { id: "tpl-cracked-obsidian", cls: "tpl-cracked-obsidian" },
                { id: "tpl-galaxy-sky", cls: "tpl-galaxy-sky" },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTemplate(item.cls)}
                  className={`group relative aspect-video rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                    backgroundType === "preset" && backgroundValue === item.cls
                      ? "border-[#a753d8] ring-2 ring-[#a753d8]/45"
                      : "border-white/10 hover:border-white/30"
                  }`}
                >
                  <div className={`w-full h-full ${item.cls} bg-cover bg-center`} />
                </button>
              ))}

              {customImages.map((item) => {
                const isSelected =
                  backgroundType === "image" && backgroundValue === item.url;
                const isDeleting = deletingUrl === item.url;
                return (
                  <div
                    key={item.id}
                    className={`group relative aspect-video rounded-lg overflow-hidden border-2 transition-all bg-black ${
                      isSelected
                        ? "border-[#a753d8] ring-2 ring-[#a753d8]/45"
                        : "border-white/10 hover:border-white/30"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectCustomMedia(item)}
                      title={item.name}
                      className="w-full h-full relative block cursor-pointer"
                    >
                      <NextImage
                        src={item.url}
                        alt={item.name}
                        fill
                        unoptimized
                        className="object-cover"
                      />
                      <span className="absolute bottom-1 left-1 max-w-[75%] truncate bg-black/75 px-1.5 py-0.5 rounded text-[8px] font-medium text-gray-200">
                        {item.name}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(deletingUrl)}
                      onClick={() => void handleDeleteCustomMedia(item)}
                      title={`Hapus ${item.name}`}
                      aria-label={`Hapus ${item.name}`}
                      className="absolute top-1.5 right-1.5 z-10 p-1.5 rounded-md bg-black/75 hover:bg-rose-600 disabled:opacity-50 text-rose-300 hover:text-white border border-white/15 transition cursor-pointer"
                    >
                      {isDeleting ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Trash2 className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Custom Upload Buttons */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400">
            <span>Custom Background Media:</span>
            {isCustomUploadedActive && backgroundValue ? (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-emerald-300">
                  Active ({backgroundType.toUpperCase()}):{" "}
                  {backgroundName || "Custom Media"}
                </span>
                <button
                  type="button"
                  onClick={handleResetToDefault}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 px-2 py-1 text-[10px] font-semibold text-gray-300 hover:text-white transition cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
            ) : (
              <span className="text-[11px] font-mono text-[#d8b4fe]">
                Template:{" "}
                {backgroundName ||
                  backgroundValue ||
                  DEFAULT_EVENT_IDENTITY_CONFIG.backgroundName}
              </span>
            )}
          </div>

          {isCustomUploadedActive && backgroundValue && (
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#09090b] border border-[#a753d8]/35">
              <div className="relative w-24 aspect-video rounded-lg overflow-hidden border border-white/10 bg-black shrink-0">
                {backgroundType === "image" ? (
                  <NextImage
                    src={backgroundValue}
                    alt={backgroundName || "Custom background preview"}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                ) : (
                  <video
                    src={backgroundValue}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">
                  {backgroundName || backgroundValue}
                </p>
                <p className="text-[11px] text-gray-400 truncate">
                  Tersimpan di: {backgroundValue}
                </p>
              </div>
            </div>
          )}

          {uploadError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadNotice && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadNotice}</span>
            </div>
          )}

          <input
            type="file"
            id="upload-video-input"
            accept="video/mp4,video/webm"
            className="hidden"
            onChange={(e) => void handleMediaUpload(e, "video", 8)}
          />
          <input
            type="file"
            id="upload-image-input"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => void handleMediaUpload(e, "image", 2)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={uploadingKind !== null || isLoading}
              onClick={() => document.getElementById("upload-video-input")?.click()}
              className="py-3 px-4 rounded-xl bg-[#18181b] hover:bg-zinc-800 disabled:opacity-60 border border-white/10 hover:border-[#a753d8]/60 text-white font-bold text-xs tracking-wider uppercase transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              {uploadingKind === "video" ? (
                <Loader2 className="w-4 h-4 text-[#d8b4fe] animate-spin" />
              ) : (
                <Film className="w-4 h-4 text-[#d8b4fe]" />
              )}
              <span>
                {uploadingKind === "video" ? "UPLOADING VIDEO..." : "UPLOAD VIDEO (8MB)"}
              </span>
            </button>
            <button
              type="button"
              disabled={uploadingKind !== null || isLoading}
              onClick={() => document.getElementById("upload-image-input")?.click()}
              className="py-3 px-4 rounded-xl bg-[#18181b] hover:bg-zinc-800 disabled:opacity-60 border border-white/10 hover:border-[#a753d8]/60 text-white font-bold text-xs tracking-wider uppercase transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              {uploadingKind === "image" ? (
                <Loader2 className="w-4 h-4 text-[#d8b4fe] animate-spin" />
              ) : (
                <ImagePlus className="w-4 h-4 text-[#d8b4fe]" />
              )}
              <span>
                {uploadingKind === "image" ? "UPLOADING IMAGE..." : "UPLOAD IMAGE (2MB)"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 4. BACKGROUND DIMMER / OVERLAY (Tepat di bawah Background Applies To Display) */}
      <div className="bg-[#130d22] border border-white/10 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#d8b4fe]" />
            <h3 className="font-bold text-xs tracking-wider text-white uppercase">
              BACKGROUND DIMMER / OVERLAY
            </h3>
          </div>
          <span className="bg-[#a753d8]/20 text-[#d8b4fe] border border-[#a753d8]/35 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold">
            {backgroundDimmer}%
          </span>
        </div>

        <div className="grid grid-cols-6 gap-2">
          {[0, 20, 30, 40, 70, 90].map((dim) => (
            <button
              key={dim}
              type="button"
              onClick={() => updateField("backgroundDimmer", dim)}
              className={`py-2 rounded-xl text-xs font-mono border transition cursor-pointer ${
                backgroundDimmer === dim
                  ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] border-[#a753d8] text-white font-bold shadow-[0_2px_8px_rgba(141,82,253,0.14)]"
                  : "bg-[#09090b] border-white/10 text-gray-400 hover:text-white hover:bg-white/5"
              }`}
            >
              {dim}%
            </button>
          ))}
        </div>
        <p className="text-[11px] text-gray-400">
          Controls how dark the background overlay is (0% is fully clear).
        </p>
      </div>

      {/* 5. LAUNCH SCREEN VISIBILITY, LAYOUT & BUTTON LABELS */}
      <div className="bg-[#130d22] border border-white/10 rounded-2xl p-5 space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-[#a753d8]/15 border border-[#a753d8]/35 text-[#d8b4fe]">
            <Smartphone className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold tracking-wider text-white uppercase">
              LAUNCH SCREEN ELEMENTS &amp; LAYOUT
            </h3>
            <p className="text-[11px] text-gray-400">
              Atur elemen yang muncul di layar pembuka (/event/{eventCode || "KODE"}).
            </p>
          </div>
        </div>

        {/* Visibility Checkboxes (1-5) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
          {(
            [
              { key: "enableEventName", label: "Enable Event Name" },
              { key: "enableEventDesc", label: "Enable Event Description" },
              { key: "enableGalleryBtn", label: "Enable Gallery Button" },
              { key: "enableSettingsBtn", label: "Enable Settings Gear Button" },
              { key: "enableFullscreenBtn", label: "Enable Fullscreen Button" },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-center gap-3 bg-[#09090b] border border-white/10 rounded-xl px-3.5 py-2.5 cursor-pointer hover:border-[#a753d8]/45 transition"
            >
              <input
                type="checkbox"
                checked={identityConfig[item.key]}
                onChange={(e) => updateField(item.key, e.target.checked)}
                className="w-4 h-4 rounded accent-[#a753d8] cursor-pointer"
              />
              <span className="text-xs font-medium text-gray-200">{item.label}</span>
            </label>
          ))}
        </div>

        {/* Standard Launch Layout (6) */}
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <label className="block text-[11px] font-bold tracking-wider text-gray-400 uppercase">
            STANDARD LAUNCH LAYOUT
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                { id: "launch-gallery", label: "USE LAUNCH & GALLERY BUTTON" },
                { id: "launch-only", label: "USE LAUNCH BUTTON ONLY" },
                { id: "custom-text", label: "USE CUSTOM TEXT TO START" },
                { id: "touch-anywhere", label: "TOUCH ANYWHERE TO START" },
              ] as const
            ).map((lay) => {
              const isSelected = identityConfig.launchLayout === lay.id;
              return (
                <button
                  key={lay.id}
                  type="button"
                  onClick={() => updateField("launchLayout", lay.id as LaunchLayoutType)}
                  className={`text-left py-3 px-3.5 rounded-xl text-[11px] font-bold tracking-wider uppercase border transition cursor-pointer ${
                    isSelected
                      ? "border-[#a753d8] bg-gradient-to-r from-[#c654ab]/20 via-[#a753d8]/20 to-[#8d52fd]/20 text-white shadow-[0_2px_8px_rgba(141,82,253,0.14)]"
                      : "border-white/10 bg-[#09090b] text-gray-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  {lay.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Start Prompt Text */}
        {identityConfig.launchLayout === "custom-text" && (
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold tracking-wider text-[#d8b4fe] uppercase">
              CUSTOM START PROMPT TEXT
            </label>
            <input
              type="text"
              value={identityConfig.customStartText}
              onChange={(e) => updateField("customStartText", e.target.value)}
              placeholder="TAP SCREEN TO START"
              className="w-full bg-[#09090b] border border-[#a753d8]/40 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#a753d8]"
            />
          </div>
        )}

        {/* Button Labels (7) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold tracking-wider text-gray-400 uppercase">
              LAUNCH BUTTON LABEL
            </label>
            <input
              type="text"
              value={identityConfig.launchLabel}
              onChange={(e) => updateField("launchLabel", e.target.value)}
              placeholder="LAUNCH"
              className="w-full bg-[#09090b] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-medium text-white focus:outline-none focus:border-[#a753d8] transition"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold tracking-wider text-gray-400 uppercase">
              GALLERY BUTTON LABEL
            </label>
            <input
              type="text"
              value={identityConfig.galleryLabel}
              onChange={(e) => updateField("galleryLabel", e.target.value)}
              placeholder="GALLERY"
              className="w-full bg-[#09090b] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-medium text-white focus:outline-none focus:border-[#a753d8] transition"
            />
          </div>
        </div>
      </div>

      {/* 6. EVENT NAME & DESCRIPTION TYPOGRAPHY (8) */}
      <section className="bg-[#130d22] border border-white/10 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() =>
              updateField("typographyEnabled", !identityConfig.typographyEnabled)
            }
            className="flex items-start gap-3 text-left flex-1 cursor-pointer"
          >
            <div className="p-1.5 rounded-lg bg-[#a753d8]/15 border border-[#a753d8]/35 text-[#d8b4fe] mt-0.5">
              <Type className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-bold tracking-wider text-white uppercase">
                  EVENT NAME &amp; DESCRIPTION TYPOGRAPHY
                </h3>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#d8b4fe] transition-transform ${
                    identityConfig.typographyEnabled ? "" : "-rotate-90"
                  }`}
                />
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Configure font sizes, alignment, colors, position, and opacity.
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`text-[10px] font-mono font-bold uppercase ${
                identityConfig.typographyEnabled ? "text-[#d8b4fe]" : "text-gray-500"
              }`}
            >
              {identityConfig.typographyEnabled ? "ON" : "OFF"}
            </span>
            <button
              type="button"
              onClick={() =>
                updateField("typographyEnabled", !identityConfig.typographyEnabled)
              }
              aria-label="Toggle Typography Section"
              className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                identityConfig.typographyEnabled ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd]" : "bg-gray-700"
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                  identityConfig.typographyEnabled ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>

        {identityConfig.typographyEnabled && (
          <div className="space-y-4 pt-3 border-t border-white/10">
            {/* Sub-Card: EVENT NAME (TITLE) */}
            <div className="bg-[#09090b] border border-white/10 rounded-xl p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-wider text-gray-200 uppercase">
                  EVENT NAME (TITLE)
                </span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={identityConfig.titleGlow}
                    onChange={(e) => updateField("titleGlow", e.target.checked)}
                    className="w-4 h-4 rounded accent-[#a753d8] cursor-pointer"
                  />
                  <span className="text-[11px] text-gray-300">Neon Glow</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    SIZE PRESET
                  </label>
                  <div className="flex items-center bg-[#130d22] border border-white/10 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        stepOption(
                          identityConfig.titleSize,
                          [22, 28, 36, 44] as const,
                          -1,
                          (v) => updateField("titleSize", v)
                        )
                      }
                      className="px-2.5 py-2 text-gray-400 hover:text-white hover:bg-white/5 transition text-xs font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <select
                      value={identityConfig.titleSize}
                      onChange={(e) => updateField("titleSize", Number(e.target.value))}
                      className="w-full bg-transparent text-xs text-gray-200 px-1 py-2 focus:outline-none"
                    >
                      <option value={22} className="bg-[#130d22]">
                        SM - Small (22px)
                      </option>
                      <option value={28} className="bg-[#130d22]">
                        MD - Medium (28px)
                      </option>
                      <option value={36} className="bg-[#130d22]">
                        XL - Extra Large (36px)
                      </option>
                      <option value={44} className="bg-[#130d22]">
                        2XL - Massive (44px)
                      </option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        stepOption(
                          identityConfig.titleSize,
                          [22, 28, 36, 44] as const,
                          1,
                          (v) => updateField("titleSize", v)
                        )
                      }
                      className="px-2.5 py-2 text-gray-400 hover:text-white hover:bg-white/5 transition text-xs font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    FONT FAMILY
                  </label>
                  <select
                    value={identityConfig.titleFont}
                    onChange={(e) =>
                      updateField("titleFont", e.target.value as TitleFontType)
                    }
                    className="w-full bg-[#130d22] border border-white/10 rounded-lg text-xs text-gray-200 px-3 py-2 focus:outline-none focus:border-[#a753d8]"
                  >
                    <option value="font-display" className="bg-[#130d22]">
                      Orbitron (Cyber)
                    </option>
                    <option value="font-sans" className="bg-[#130d22]">
                      Inter (Modern)
                    </option>
                    <option value="font-mono" className="bg-[#130d22]">
                      JetBrains (Tech)
                    </option>
                    <option value="font-serif" className="bg-[#130d22]">
                      Cinzel (Luxury)
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    VERTICAL POSITION
                  </label>
                  <select
                    value={identityConfig.titleVPos}
                    onChange={(e) =>
                      updateField("titleVPos", e.target.value as TitleVPosType)
                    }
                    className="w-full bg-[#130d22] border border-white/10 rounded-lg text-xs text-gray-200 px-3 py-2 focus:outline-none focus:border-[#a753d8]"
                  >
                    <option value="top" className="bg-[#130d22]">
                      Top / Upper
                    </option>
                    <option value="center" className="bg-[#130d22]">
                      Middle / Center
                    </option>
                    <option value="bottom" className="bg-[#130d22]">
                      Bottom / Lower
                    </option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    HORIZONTAL ALIGN
                  </label>
                  <div className="grid grid-cols-3 gap-1 bg-[#130d22] p-1 rounded-lg border border-white/10">
                    {(
                      [
                        { id: "left", Icon: AlignLeft },
                        { id: "center", Icon: AlignCenter },
                        { id: "right", Icon: AlignRight },
                      ] as const
                    ).map(({ id, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateField("titleAlign", id as AlignType)}
                        className={`py-1.5 rounded-md flex items-center justify-center transition cursor-pointer ${
                          identityConfig.titleAlign === id
                            ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-white shadow-sm"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    TEXT COLOR
                  </label>
                  <div className="flex items-center gap-2 bg-[#130d22] border border-white/10 rounded-lg px-2.5 py-1.5">
                    <input
                      type="color"
                      value={
                        /^#[0-9a-f]{6}$/i.test(identityConfig.titleColor)
                          ? identityConfig.titleColor
                          : "#ffffff"
                      }
                      onChange={(e) => updateField("titleColor", e.target.value)}
                      className="w-6 h-6 cursor-pointer bg-transparent border-0"
                    />
                    <input
                      type="text"
                      value={identityConfig.titleColor.toUpperCase()}
                      onChange={(e) => handleHexInput("titleColor", e.target.value)}
                      className="w-full bg-transparent text-xs font-mono text-gray-200 uppercase focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                      TEXT OPACITY
                    </label>
                    <span className="text-[10px] font-mono bg-[#a753d8]/20 text-[#d8b4fe] px-2 py-0.5 rounded">
                      {identityConfig.titleOpacity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={identityConfig.titleOpacity}
                    onChange={(e) => updateField("titleOpacity", Number(e.target.value))}
                    className="w-full accent-[#a753d8] bg-gray-700 h-2 rounded-lg cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Sub-Card: EVENT DESCRIPTION (SUBTITLE) */}
            <div className="bg-[#09090b] border border-white/10 rounded-xl p-4 space-y-3.5">
              <span className="block text-[11px] font-bold tracking-wider text-gray-200 uppercase">
                EVENT DESCRIPTION (SUBTITLE)
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    SIZE PRESET
                  </label>
                  <div className="flex items-center bg-[#130d22] border border-white/10 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        stepOption(
                          identityConfig.descSize,
                          [10, 12, 15, 18] as const,
                          -1,
                          (v) => updateField("descSize", v)
                        )
                      }
                      className="px-2.5 py-2 text-gray-400 hover:text-white hover:bg-white/5 transition text-xs font-bold cursor-pointer"
                    >
                      -
                    </button>
                    <select
                      value={identityConfig.descSize}
                      onChange={(e) => updateField("descSize", Number(e.target.value))}
                      className="w-full bg-transparent text-xs text-gray-200 px-1 py-2 focus:outline-none"
                    >
                      <option value={10} className="bg-[#130d22]">
                        XS - Micro (10px)
                      </option>
                      <option value={12} className="bg-[#130d22]">
                        SM - Small (12px)
                      </option>
                      <option value={15} className="bg-[#130d22]">
                        MD - Medium (15px)
                      </option>
                      <option value={18} className="bg-[#130d22]">
                        LG - Large (18px)
                      </option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        stepOption(
                          identityConfig.descSize,
                          [10, 12, 15, 18] as const,
                          1,
                          (v) => updateField("descSize", v)
                        )
                      }
                      className="px-2.5 py-2 text-gray-400 hover:text-white hover:bg-white/5 transition text-xs font-bold cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    FONT FAMILY
                  </label>
                  <select
                    value={identityConfig.descFont}
                    onChange={(e) =>
                      updateField("descFont", e.target.value as DescFontType)
                    }
                    className="w-full bg-[#130d22] border border-white/10 rounded-lg text-xs text-gray-200 px-3 py-2 focus:outline-none focus:border-[#a753d8]"
                  >
                    <option value="font-sans" className="bg-[#130d22]">
                      Inter (Clean Sans)
                    </option>
                    <option value="font-mono" className="bg-[#130d22]">
                      JetBrains (Mono)
                    </option>
                    <option value="font-display" className="bg-[#130d22]">
                      Orbitron (Tech)
                    </option>
                    <option value="font-editorial" className="bg-[#130d22]">
                      Playfair (Editorial)
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    LETTER SPACING
                  </label>
                  <select
                    value={identityConfig.descSpacing}
                    onChange={(e) => updateField("descSpacing", e.target.value)}
                    className="w-full bg-[#130d22] border border-white/10 rounded-lg text-xs text-gray-200 px-3 py-2 focus:outline-none focus:border-[#a753d8]"
                  >
                    <option value="0.02em" className="bg-[#130d22]">
                      Normal (0.02em)
                    </option>
                    <option value="0.15em" className="bg-[#130d22]">
                      Wide (0.15em)
                    </option>
                    <option value="0.28em" className="bg-[#130d22]">
                      Ultra Wide (0.28em)
                    </option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    HORIZONTAL ALIGN
                  </label>
                  <div className="grid grid-cols-3 gap-1 bg-[#130d22] p-1 rounded-lg border border-white/10">
                    {(
                      [
                        { id: "left", Icon: AlignLeft },
                        { id: "center", Icon: AlignCenter },
                        { id: "right", Icon: AlignRight },
                      ] as const
                    ).map(({ id, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateField("descAlign", id as AlignType)}
                        className={`py-1.5 rounded-md flex items-center justify-center transition cursor-pointer ${
                          identityConfig.descAlign === id
                            ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-white shadow-sm"
                            : "text-gray-400 hover:text-white"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    TEXT COLOR
                  </label>
                  <div className="flex items-center gap-2 bg-[#130d22] border border-white/10 rounded-lg px-2.5 py-1.5">
                    <input
                      type="color"
                      value={
                        /^#[0-9a-f]{6}$/i.test(identityConfig.descColor)
                          ? identityConfig.descColor
                          : "#d1d5db"
                      }
                      onChange={(e) => updateField("descColor", e.target.value)}
                      className="w-6 h-6 cursor-pointer bg-transparent border-0"
                    />
                    <input
                      type="text"
                      value={identityConfig.descColor.toUpperCase()}
                      onChange={(e) => handleHexInput("descColor", e.target.value)}
                      className="w-full bg-transparent text-xs font-mono text-gray-200 uppercase focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                      TEXT OPACITY
                    </label>
                    <span className="text-[10px] font-mono bg-[#a753d8]/20 text-[#d8b4fe] px-2 py-0.5 rounded">
                      {identityConfig.descOpacity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={identityConfig.descOpacity}
                    onChange={(e) => updateField("descOpacity", Number(e.target.value))}
                    className="w-full accent-[#a753d8] bg-gray-700 h-2 rounded-lg cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 7. LOGO (OPTIONAL) CONFIGURATION (10) */}
      <section className="bg-[#130d22] border border-white/10 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => updateField("logoEnabled", !identityConfig.logoEnabled)}
            className="flex items-start gap-3 text-left flex-1 cursor-pointer"
          >
            <div className="p-1.5 rounded-lg bg-[#a753d8]/15 border border-[#a753d8]/35 text-[#d8b4fe] mt-0.5">
              <BadgeCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-bold tracking-wider text-white uppercase">
                  LOGO (OPTIONAL) CONFIGURATION
                </h3>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#d8b4fe] transition-transform ${
                    identityConfig.logoEnabled ? "" : "-rotate-90"
                  }`}
                />
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Upload or link your brand logo, adjust size, position, and opacity.
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`text-[10px] font-mono font-bold uppercase ${
                identityConfig.logoEnabled ? "text-[#d8b4fe]" : "text-gray-500"
              }`}
            >
              {identityConfig.logoEnabled ? "ON" : "OFF"}
            </span>
            <button
              type="button"
              onClick={() => updateField("logoEnabled", !identityConfig.logoEnabled)}
              aria-label="Toggle Logo Section"
              className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                identityConfig.logoEnabled ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd]" : "bg-gray-700"
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                  identityConfig.logoEnabled ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>

        {identityConfig.logoEnabled && (
          <div className="space-y-4 pt-3 border-t border-white/10">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="w-20 h-20 rounded-xl bg-[#09090b] border border-dashed border-white/20 flex flex-col items-center justify-center text-gray-500 shrink-0 overflow-hidden relative">
                {identityConfig.logoUrl && !logoLoadError ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={identityConfig.logoUrl}
                    alt="Logo preview"
                    className="w-full h-full object-contain p-1.5"
                    onError={() => setLogoLoadError(true)}
                  />
                ) : logoLoadError ? (
                  <span className="text-[10px] text-rose-400 text-center px-1">
                    Invalid URL
                  </span>
                ) : (
                  <>
                    <ImagePlus className="w-5 h-5 mb-1" />
                    <span className="text-[9px] uppercase tracking-wider">NO LOGO</span>
                  </>
                )}
              </div>

              <div className="flex-1 w-full space-y-2.5">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => void handleLogoUpload(e)}
                />
                <button
                  type="button"
                  disabled={uploadingKind !== null || isLoading}
                  onClick={() => logoInputRef.current?.click()}
                  className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#c654ab]/15 via-[#a753d8]/15 to-[#8d52fd]/15 hover:from-[#c654ab]/25 hover:via-[#a753d8]/25 hover:to-[#8d52fd]/25 disabled:opacity-60 border border-[#a753d8]/40 text-[#d8b4fe] text-xs font-bold tracking-wider uppercase flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  {uploadingKind === "logo" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {uploadingKind === "logo"
                      ? "UPLOADING LOGO..."
                      : "UPLOAD LOGO FILE (MAX 2MB)"}
                  </span>
                </button>

                <div>
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase mb-1">
                    OR DIRECT IMAGE URL
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="https://example.com/logo.png"
                      value={identityConfig.logoUrl}
                      onChange={(e) => {
                        setLogoLoadError(false);
                        setLogoError(null);
                        updateField("logoUrl", e.target.value);
                      }}
                      className="w-full bg-[#09090b] border border-white/10 rounded-lg px-3 py-2 text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-[#a753d8]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setLogoLoadError(false);
                        setLogoError(null);
                        updateField("logoUrl", "");
                      }}
                      title="Hapus Logo"
                      className="px-2.5 bg-[#09090b] hover:bg-rose-500/20 border border-white/10 hover:border-rose-500/40 rounded-lg text-gray-400 hover:text-rose-300 transition cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {logoError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{logoError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                  LOGO SIZE
                </label>
                <div className="flex items-center bg-[#09090b] border border-white/10 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      stepOption(
                        identityConfig.logoSize,
                        [32, 48, 64, 88, 112] as const,
                        -1,
                        (v) => updateField("logoSize", v)
                      )
                    }
                    className="px-2.5 py-2 text-gray-400 hover:text-white hover:bg-white/5 transition text-xs font-bold cursor-pointer"
                  >
                    -
                  </button>
                  <select
                    value={identityConfig.logoSize}
                    onChange={(e) => updateField("logoSize", Number(e.target.value))}
                    className="w-full bg-transparent text-xs text-gray-200 px-1 py-2 focus:outline-none"
                  >
                    <option value={32} className="bg-[#130d22]">
                      XS - 32px
                    </option>
                    <option value={48} className="bg-[#130d22]">
                      SM - 48px
                    </option>
                    <option value={64} className="bg-[#130d22]">
                      MD - 64px
                    </option>
                    <option value={88} className="bg-[#130d22]">
                      LG - 88px
                    </option>
                    <option value={112} className="bg-[#130d22]">
                      XL - 112px
                    </option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      stepOption(
                        identityConfig.logoSize,
                        [32, 48, 64, 88, 112] as const,
                        1,
                        (v) => updateField("logoSize", v)
                      )
                    }
                    className="px-2.5 py-2 text-gray-400 hover:text-white hover:bg-white/5 transition text-xs font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                  LOGO POSITION
                </label>
                <select
                  value={identityConfig.logoPos}
                  onChange={(e) =>
                    updateField("logoPos", e.target.value as LogoPositionType)
                  }
                  className="w-full bg-[#09090b] border border-white/10 rounded-lg text-xs text-gray-200 px-3 py-2 focus:outline-none focus:border-[#a753d8]"
                >
                  <option value="top" className="bg-[#130d22]">
                    Top (Above Title)
                  </option>
                  <option value="below-title" className="bg-[#130d22]">
                    Below Title
                  </option>
                  <option value="bottom" className="bg-[#130d22]">
                    Bottom Footer
                  </option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                  ALIGNMENT
                </label>
                <div className="grid grid-cols-3 gap-1 bg-[#09090b] p-1 rounded-lg border border-white/10">
                  {(
                    [
                      { id: "left", Icon: AlignLeft },
                      { id: "center", Icon: AlignCenter },
                      { id: "right", Icon: AlignRight },
                    ] as const
                  ).map(({ id, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateField("logoAlign", id as AlignType)}
                      className={`py-1.5 rounded-md flex items-center justify-center transition cursor-pointer ${
                        identityConfig.logoAlign === id
                          ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-white shadow-sm"
                          : "text-gray-400 hover:text-white"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    LOGO OPACITY
                  </label>
                  <span className="text-[10px] font-mono bg-[#a753d8]/20 text-[#d8b4fe] px-2 py-0.5 rounded">
                    {identityConfig.logoOpacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={identityConfig.logoOpacity}
                  onChange={(e) => updateField("logoOpacity", Number(e.target.value))}
                  className="w-full accent-[#a753d8] bg-gray-700 h-2 rounded-lg cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 8. BUTTONS STYLING & SHAPE (11) */}
      <section className="bg-[#130d22] border border-white/10 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() =>
              updateField("buttonsEnabled", !identityConfig.buttonsEnabled)
            }
            className="flex items-start gap-3 text-left flex-1 cursor-pointer"
          >
            <div className="p-1.5 rounded-lg bg-[#a753d8]/15 border border-[#a753d8]/35 text-[#d8b4fe] mt-0.5">
              <MousePointerClick className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-bold tracking-wider text-white uppercase">
                  BUTTONS STYLING &amp; SHAPE
                </h3>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#d8b4fe] transition-transform ${
                    identityConfig.buttonsEnabled ? "" : "-rotate-90"
                  }`}
                />
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Dimensions, shapes, borders, glow effects, opacity, and colors.
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`text-[10px] font-mono font-bold uppercase ${
                identityConfig.buttonsEnabled ? "text-[#d8b4fe]" : "text-gray-500"
              }`}
            >
              {identityConfig.buttonsEnabled ? "ON" : "OFF"}
            </span>
            <button
              type="button"
              onClick={() =>
                updateField("buttonsEnabled", !identityConfig.buttonsEnabled)
              }
              aria-label="Toggle Buttons Section"
              className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                identityConfig.buttonsEnabled ? "bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd]" : "bg-gray-700"
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                  identityConfig.buttonsEnabled ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </div>

        {identityConfig.buttonsEnabled && (
          <div className="space-y-4 pt-3 border-t border-white/10">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                  BUTTON SIZE
                </label>
                <div className="flex items-center bg-[#09090b] border border-white/10 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      stepOption(
                        identityConfig.btnSize,
                        ["sm", "md", "lg"] as const,
                        -1,
                        (v) => updateField("btnSize", v)
                      )
                    }
                    className="px-2.5 py-2 text-gray-400 hover:text-white hover:bg-white/5 transition text-xs font-bold cursor-pointer"
                  >
                    -
                  </button>
                  <select
                    value={identityConfig.btnSize}
                    onChange={(e) =>
                      updateField("btnSize", e.target.value as ButtonSizeType)
                    }
                    className="w-full bg-transparent text-xs text-gray-200 px-1 py-2 focus:outline-none"
                  >
                    <option value="sm" className="bg-[#130d22]">
                      SM (Compact)
                    </option>
                    <option value="md" className="bg-[#130d22]">
                      MD (Standard)
                    </option>
                    <option value="lg" className="bg-[#130d22]">
                      LG (Large)
                    </option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      stepOption(
                        identityConfig.btnSize,
                        ["sm", "md", "lg"] as const,
                        1,
                        (v) => updateField("btnSize", v)
                      )
                    }
                    className="px-2.5 py-2 text-gray-400 hover:text-white hover:bg-white/5 transition text-xs font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                  BUTTON WIDTH
                </label>
                <select
                  value={identityConfig.btnWidth}
                  onChange={(e) =>
                    updateField("btnWidth", e.target.value as ButtonWidthType)
                  }
                  className="w-full bg-[#09090b] border border-white/10 rounded-lg text-xs text-gray-200 px-3 py-2 focus:outline-none focus:border-[#a753d8]"
                >
                  <option value="auto" className="bg-[#130d22]">
                    Auto Fit
                  </option>
                  <option value="medium" className="bg-[#130d22]">
                    Medium (120px)
                  </option>
                  <option value="wide" className="bg-[#130d22]">
                    Wide (160px)
                  </option>
                  <option value="full" className="bg-[#130d22]">
                    Full Width
                  </option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                  CORNER RADIUS / SHAPE
                </label>
                <select
                  value={identityConfig.btnShape}
                  onChange={(e) =>
                    updateField("btnShape", e.target.value as ButtonShapeType)
                  }
                  className="w-full bg-[#09090b] border border-white/10 rounded-lg text-xs text-gray-200 px-3 py-2 focus:outline-none focus:border-[#a753d8]"
                >
                  <option value="sharp" className="bg-[#130d22]">
                    Sharp / Cyber (4px)
                  </option>
                  <option value="rounded" className="bg-[#130d22]">
                    Rounded (10px)
                  </option>
                  <option value="pill" className="bg-[#130d22]">
                    Pill / Capsule (99px)
                  </option>
                  <option value="square" className="bg-[#130d22]">
                    Brutalist Square (0px)
                  </option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                  BUTTON POSITION
                </label>
                <select
                  value={identityConfig.btnPos}
                  onChange={(e) =>
                    updateField("btnPos", e.target.value as ButtonPositionType)
                  }
                  className="w-full bg-[#09090b] border border-white/10 rounded-lg text-xs text-gray-200 px-3 py-2 focus:outline-none focus:border-[#a753d8]"
                >
                  <option value="below-title" className="bg-[#130d22]">
                    Center (Below Title)
                  </option>
                  <option value="bottom" className="bg-[#130d22]">
                    Bottom Docked
                  </option>
                </select>
              </div>
            </div>

            {/* Sub-Card: PRIMARY LAUNCH BUTTON COLORS */}
            <div className="bg-[#09090b] border border-white/10 rounded-xl p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-wider text-gray-200 uppercase">
                  PRIMARY LAUNCH BUTTON COLORS
                </span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={identityConfig.btnGlow}
                    onChange={(e) => updateField("btnGlow", e.target.checked)}
                    className="w-4 h-4 rounded accent-[#a753d8] cursor-pointer"
                  />
                  <span className="text-[11px] text-gray-300">Button Glow</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    BACKGROUND COLOR
                  </label>
                  <div className="flex items-center gap-2 bg-[#130d22] border border-white/10 rounded-lg px-2.5 py-1.5">
                    <input
                      type="color"
                      value={
                        /^#[0-9a-f]{6}$/i.test(identityConfig.primaryBg)
                          ? identityConfig.primaryBg
                          : "#9333ea"
                      }
                      onChange={(e) => updateField("primaryBg", e.target.value)}
                      className="w-6 h-6 cursor-pointer bg-transparent border-0"
                    />
                    <input
                      type="text"
                      value={identityConfig.primaryBg.toUpperCase()}
                      onChange={(e) => handleHexInput("primaryBg", e.target.value)}
                      className="w-full bg-transparent text-xs font-mono text-gray-200 uppercase focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    TEXT COLOR
                  </label>
                  <div className="flex items-center gap-2 bg-[#130d22] border border-white/10 rounded-lg px-2.5 py-1.5">
                    <input
                      type="color"
                      value={
                        /^#[0-9a-f]{6}$/i.test(identityConfig.primaryText)
                          ? identityConfig.primaryText
                          : "#ffffff"
                      }
                      onChange={(e) => updateField("primaryText", e.target.value)}
                      className="w-6 h-6 cursor-pointer bg-transparent border-0"
                    />
                    <input
                      type="text"
                      value={identityConfig.primaryText.toUpperCase()}
                      onChange={(e) => handleHexInput("primaryText", e.target.value)}
                      className="w-full bg-transparent text-xs font-mono text-gray-200 uppercase focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                      BACKGROUND OPACITY
                    </label>
                    <span className="text-[10px] font-mono bg-[#a753d8]/20 text-[#d8b4fe] px-2 py-0.5 rounded">
                      {identityConfig.primaryOpacity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={identityConfig.primaryOpacity}
                    onChange={(e) =>
                      updateField("primaryOpacity", Number(e.target.value))
                    }
                    className="w-full accent-[#a753d8] bg-gray-700 h-2 rounded-lg cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    BORDER WIDTH
                  </label>
                  <select
                    value={identityConfig.primaryBorder}
                    onChange={(e) =>
                      updateField("primaryBorder", Number(e.target.value))
                    }
                    className="w-full bg-[#130d22] border border-white/10 rounded-lg text-xs text-gray-200 px-3 py-2 focus:outline-none focus:border-[#a753d8]"
                  >
                    <option value={0} className="bg-[#130d22]">
                      None (0px)
                    </option>
                    <option value={1} className="bg-[#130d22]">
                      Standard (1px)
                    </option>
                    <option value={2} className="bg-[#130d22]">
                      Thick (2px)
                    </option>
                  </select>
                </div>
              </div>
            </div>

            {/* Sub-Card: SECONDARY GALLERY BUTTON COLORS */}
            <div className="bg-[#09090b] border border-white/10 rounded-xl p-4 space-y-3.5">
              <span className="block text-[11px] font-bold tracking-wider text-gray-200 uppercase">
                SECONDARY GALLERY BUTTON COLORS
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    BACKGROUND COLOR
                  </label>
                  <div className="flex items-center gap-2 bg-[#130d22] border border-white/10 rounded-lg px-2.5 py-1.5">
                    <input
                      type="color"
                      value={
                        /^#[0-9a-f]{6}$/i.test(identityConfig.secondaryBg)
                          ? identityConfig.secondaryBg
                          : "#121216"
                      }
                      onChange={(e) => updateField("secondaryBg", e.target.value)}
                      className="w-6 h-6 cursor-pointer bg-transparent border-0"
                    />
                    <input
                      type="text"
                      value={identityConfig.secondaryBg.toUpperCase()}
                      onChange={(e) => handleHexInput("secondaryBg", e.target.value)}
                      className="w-full bg-transparent text-xs font-mono text-gray-200 uppercase focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    TEXT COLOR
                  </label>
                  <div className="flex items-center gap-2 bg-[#130d22] border border-white/10 rounded-lg px-2.5 py-1.5">
                    <input
                      type="color"
                      value={
                        /^#[0-9a-f]{6}$/i.test(identityConfig.secondaryText)
                          ? identityConfig.secondaryText
                          : "#ffffff"
                      }
                      onChange={(e) => updateField("secondaryText", e.target.value)}
                      className="w-6 h-6 cursor-pointer bg-transparent border-0"
                    />
                    <input
                      type="text"
                      value={identityConfig.secondaryText.toUpperCase()}
                      onChange={(e) =>
                        handleHexInput("secondaryText", e.target.value)
                      }
                      className="w-full bg-transparent text-xs font-mono text-gray-200 uppercase focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] font-bold tracking-wider text-gray-400 uppercase">
                    BACKGROUND OPACITY
                  </label>
                  <span className="text-[10px] font-mono bg-[#a753d8]/20 text-[#d8b4fe] px-2 py-0.5 rounded">
                    {identityConfig.secondaryOpacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={identityConfig.secondaryOpacity}
                  onChange={(e) =>
                    updateField("secondaryOpacity", Number(e.target.value))
                  }
                  className="w-full accent-[#a753d8] bg-gray-700 h-2 rounded-lg cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Info Panduan Bawah */}
      <div className="bg-[#130d22]/50 border border-white/5 rounded-xl p-4 flex items-start space-x-3 text-xs text-gray-400">
        <span className="text-yellow-400 font-bold">💡</span>
        <p>
          <strong className="text-white">How it works:</strong> If a guest touches the
          screen, chooses templates or begins session, but walks away without touching
          the screen for{" "}
          <strong className="text-white">{autoResetSeconds} seconds</strong>, the booth
          automatically cancels and returns to the initial home screen. Strictly exempt
          during AI rendering, photo processing, and the final render result screen.
        </p>
      </div>
    </div>
  );
}
