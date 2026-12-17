"use client";

import { useState } from "react";
import NextImage from "next/image";
import {
  Download,
  Eye,
  Maximize,
  Monitor,
  Play,
  Printer,
  RefreshCw,
  Settings,
  Share2,
  Smartphone,
  Sparkles,
  Square,
  Tablet,
  Video,
} from "lucide-react";
import {
  DEFAULT_EVENT_IDENTITY_CONFIG,
  DEFAULT_GUEST_DOWNLOAD_CONFIG,
  DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  type EventIdentityConfig,
  type GuestDownloadConfig,
  type IdentityBackgroundType,
  type LogoPositionType,
  type OutputOverlayTemplateItem,
  type ScreenKonvensionalConfig,
} from "@/lib/event-settings-types";
import {
  getJustifyAlignClass,
  getLaunchButtonRadius,
  getLaunchButtonSizeClasses,
  getLaunchButtonWidthClasses,
  getLaunchFontFamily,
  hexToRgba,
} from "@/lib/launch-ui-helpers";
import ScreenKonvensionalPreviewFrame from "@/components/event/sidebar/ScreenKonvensionalPreviewFrame";

export { ScreenKonvensionalPreviewFrame };

export type PreviewDeviceMode = "mobile" | "tablet" | "monitor";

interface LivePreviewOverlayProps {
  eventCode?: string;
  // Properti untuk Booth Identity & Output (strictly view-only device size)
  previewDevice?: PreviewDeviceMode;
  setPreviewDevice?: (mode: PreviewDeviceMode) => void;
  selectedBackground?: string;
  backgroundType?: IdentityBackgroundType;
  backgroundValue?: string;
  eventName?: string;
  eventDesc?: string;
  identityConfig?: EventIdentityConfig;

  // Properti khusus untuk Screen Konvensional
  screenConfig?: ScreenKonvensionalConfig;
  customOverlays?: OutputOverlayTemplateItem[];
  activeOverlayUrl?: string;
  activeOverlayName?: string;
  activeOverlayDimensions?: string;
  isSimulating?: boolean;
  previewView?: "live" | "review";
  onChangePreviewView?: (view: "live" | "review") => void;
  startTriggerNonce?: number;
  cancelTriggerNonce?: number;
  onSimulatingChange?: (running: boolean) => void;
  onVirtualCameraChange?: (isVirtual: boolean) => void;
  onStartSimulation?: () => void;
  onCancelSimulation?: () => void;
  onScreenToast?: (
    message: string,
    type?: "info" | "success" | "warning" | "error"
  ) => void;

  // Properti khusus untuk Guest Download Page (Result Screen / Screen Sharing)
  activeTab?: string; // "identity", "output", "screen", "guest"
  guestConfig?: GuestDownloadConfig;
  onDownload?: (type: "Photo" | "Video") => void;
}

const SAMPLE_AI_PHOTOS = [
  "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=800&q=80",
  "https://images.unsplash.com/photo-1552196563-55cd4e45efb3?auto=format&fit=crop&w=800&q=80",
];

const SAMPLE_ORIGINAL_PHOTO =
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80";

export function LaunchScreenPreviewFrame({
  identityConfig = DEFAULT_EVENT_IDENTITY_CONFIG,
  eventName = "",
  eventDesc = "",
  backgroundType,
  backgroundValue,
  layoutMode = "mobile",
  className = "w-full h-full",
}: {
  identityConfig?: EventIdentityConfig;
  eventName?: string;
  eventDesc?: string;
  backgroundType?: IdentityBackgroundType;
  backgroundValue?: string;
  layoutMode?: PreviewDeviceMode;
  className?: string;
}) {
  const effectiveBgType = backgroundType ?? identityConfig.backgroundType;
  const effectiveBgValue = backgroundValue ?? identityConfig.backgroundValue;
  const isPresetBg = effectiveBgType === "preset";
  const isLandscapePreview = layoutMode === "tablet" || layoutMode === "monitor";
  const isMonitorPreview = layoutMode === "monitor";

  const renderIdentityLogo = (slot: LogoPositionType) => {
    if (
      !identityConfig.logoEnabled ||
      !identityConfig.logoUrl ||
      identityConfig.logoPos !== slot
    ) {
      return null;
    }

    const logoScale = isMonitorPreview ? 0.24 : isLandscapePreview ? 0.3 : 0.42;
    const scaledHeight = Math.max(12, Math.round(identityConfig.logoSize * logoScale));
    const justifyClass = getJustifyAlignClass(identityConfig.logoAlign);
    const spacingClass =
      slot === "top"
        ? isLandscapePreview
          ? "mb-1"
          : "mb-2"
        : slot === "below-title"
          ? isLandscapePreview
            ? "mt-1"
            : "mt-2"
          : "w-full";

    return (
      <div className={`w-full flex ${justifyClass} ${spacingClass}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={identityConfig.logoUrl}
          alt="Event Logo"
          style={{
            height: `${scaledHeight}px`,
            opacity: identityConfig.logoOpacity / 100,
          }}
          className="object-contain max-w-full"
        />
      </div>
    );
  };

  const renderIdentityButtons = () => {
    if (!identityConfig.buttonsEnabled) return null;

    if (identityConfig.launchLayout === "custom-text") {
      return (
        <span
          className={`px-2 py-0.5 font-bold tracking-[0.18em] text-white uppercase animate-pulse text-center ${
            isLandscapePreview ? "text-[8px]" : "text-[9px]"
          }`}
        >
          {identityConfig.customStartText || "TAP SCREEN TO START"}
        </span>
      );
    }

    if (identityConfig.launchLayout === "touch-anywhere") {
      return (
        <div className="flex flex-col items-center gap-0.5 text-gray-200 animate-pulse">
          <Sparkles className={isLandscapePreview ? "w-3 h-3 text-purple-400" : "w-4 h-4 text-purple-400"} />
          <span className="text-[7.5px] font-mono tracking-[0.16em] uppercase">
            TOUCH ANYWHERE TO START
          </span>
        </div>
      );
    }

    const sizeClass = isLandscapePreview
      ? identityConfig.btnSize === "sm"
        ? "py-0.5 px-2 text-[7px]"
        : identityConfig.btnSize === "lg"
          ? "py-1 px-3.5 text-[8.5px]"
          : "py-1 px-2.5 text-[7.5px]"
      : getLaunchButtonSizeClasses(identityConfig.btnSize, "preview");

    const widthClass = isLandscapePreview
      ? identityConfig.btnWidth === "full"
        ? "flex-1 min-w-0 max-w-[112px]"
        : identityConfig.btnWidth === "wide"
          ? "min-w-[82px]"
          : identityConfig.btnWidth === "auto"
            ? "w-auto"
            : "min-w-[68px]"
      : getLaunchButtonWidthClasses(identityConfig.btnWidth, "preview");

    const radiusStyle = getLaunchButtonRadius(identityConfig.btnShape);
    const primaryBgRgba = hexToRgba(
      identityConfig.primaryBg,
      identityConfig.primaryOpacity
    );
    const primaryGlow = identityConfig.btnGlow
      ? `0 0 12px ${hexToRgba(identityConfig.primaryBg, 0.75)}`
      : "none";
    const secBgRgba = hexToRgba(
      identityConfig.secondaryBg,
      identityConfig.secondaryOpacity
    );

    const hasGalleryBtn =
      identityConfig.launchLayout === "launch-gallery" &&
      identityConfig.enableGalleryBtn;

    return (
      <div
        className={`flex items-center justify-center ${
          isLandscapePreview
            ? "flex-row gap-2 w-full max-w-[236px]"
            : identityConfig.btnWidth === "full" || identityConfig.btnWidth === "wide"
              ? "flex-col gap-1.5 w-full"
              : "flex-wrap gap-1.5 w-full"
        }`}
      >
        <span
          style={{
            backgroundColor: primaryBgRgba,
            color: identityConfig.primaryText,
            borderRadius: radiusStyle,
            border: `${identityConfig.primaryBorder}px solid rgba(255,255,255,0.25)`,
            boxShadow: primaryGlow,
          }}
          className={`${sizeClass} ${widthClass} font-bold tracking-wider uppercase flex items-center justify-center whitespace-nowrap`}
        >
          {identityConfig.launchLabel || "LAUNCH"}
        </span>

        {hasGalleryBtn && (
          <span
            style={{
              backgroundColor: secBgRgba,
              color: identityConfig.secondaryText,
              borderRadius: radiusStyle,
              border: "1px solid rgba(255,255,255,0.2)",
            }}
            className={`${sizeClass} ${widthClass} font-semibold tracking-wider uppercase backdrop-blur-sm flex items-center justify-center whitespace-nowrap`}
          >
            {identityConfig.galleryLabel || "GALLERY"}
          </span>
        )}
      </div>
    );
  };

  const titleVerticalAlignClass =
    (identityConfig.typographyEnabled ? identityConfig.titleVPos : "center") === "top"
      ? "justify-start pt-0.5"
      : (identityConfig.typographyEnabled ? identityConfig.titleVPos : "center") ===
          "bottom"
        ? "justify-end pb-0.5"
        : "justify-center";

  const titleScale = isMonitorPreview ? 0.3 : isLandscapePreview ? 0.35 : 0.46;
  const descScale = isMonitorPreview ? 0.5 : isLandscapePreview ? 0.56 : 0.7;

  const previewTitleFontSize = identityConfig.typographyEnabled
    ? Math.max(10, Math.round(identityConfig.titleSize * titleScale))
    : isMonitorPreview
      ? 12
      : isLandscapePreview
        ? 13
        : 15;

  const previewDescFontSize = identityConfig.typographyEnabled
    ? Math.max(7, Math.round(identityConfig.descSize * descScale))
    : isLandscapePreview
      ? 8
      : 10;

  return (
    <div
      className={`border border-white/10 rounded-xl flex flex-col justify-between relative overflow-hidden transition-all duration-300 ease-in-out bg-cover bg-center ${
        isMonitorPreview ? "px-3 py-2" : isLandscapePreview ? "px-3 py-2.5" : "p-3"
      } ${isPresetBg ? effectiveBgValue || "tpl-hex" : "bg-black"} ${className}`}
    >
      {effectiveBgType === "image" && effectiveBgValue && (
        <NextImage
          src={effectiveBgValue}
          alt="Custom Event Background"
          fill
          unoptimized
          className="object-cover rounded-xl z-0 pointer-events-none"
        />
      )}
      {effectiveBgType === "video" && effectiveBgValue && (
        <video
          key={effectiveBgValue}
          src={effectiveBgValue}
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover rounded-xl z-0 pointer-events-none"
        />
      )}

      {/* Dynamic Background Dimmer */}
      <div
        className="absolute inset-0 bg-black rounded-xl z-0 pointer-events-none transition-opacity duration-200"
        style={{ opacity: (identityConfig.backgroundDimmer ?? 40) / 100 }}
      />

      {/* Top Utility Buttons */}
      <div className="relative z-10 flex items-center justify-between w-full shrink-0">
        <span
          className={`${
            isLandscapePreview ? "w-4 h-4" : "w-5 h-5"
          } rounded-md bg-black/55 border border-white/20 flex items-center justify-center text-gray-200 ${
            identityConfig.enableSettingsBtn ? "opacity-100" : "opacity-0"
          }`}
        >
          <Settings className={isLandscapePreview ? "w-2 h-2" : "w-2.5 h-2.5"} />
        </span>
        <span
          className={`${
            isLandscapePreview ? "w-4 h-4" : "w-5 h-5"
          } rounded-md bg-black/55 border border-white/20 flex items-center justify-center text-gray-200 ${
            identityConfig.enableFullscreenBtn ? "opacity-100" : "opacity-0"
          }`}
        >
          <Maximize className={isLandscapePreview ? "w-2 h-2" : "w-2.5 h-2.5"} />
        </span>
      </div>

      {/* Center Content Stack */}
      <div
        className={`relative z-10 flex-1 flex flex-col w-full min-h-0 px-1 ${
          isLandscapePreview ? "py-0.5" : "py-1.5"
        } ${titleVerticalAlignClass}`}
      >
        {renderIdentityLogo("top")}

        <div className={`${isLandscapePreview ? "space-y-0.5" : "space-y-1"} w-full`}>
          {identityConfig.enableEventName && (
            <h3
              style={
                identityConfig.typographyEnabled
                  ? {
                      fontFamily: getLaunchFontFamily(identityConfig.titleFont),
                      fontSize: `${previewTitleFontSize}px`,
                      color: identityConfig.titleColor,
                      opacity: identityConfig.titleOpacity / 100,
                      textAlign: identityConfig.titleAlign,
                      textShadow: identityConfig.titleGlow
                        ? `0 0 12px ${hexToRgba(
                            identityConfig.primaryBg,
                            0.85
                          )}, 0 2px 6px rgba(0,0,0,0.9)`
                        : "0 2px 6px rgba(0,0,0,0.8)",
                    }
                  : {
                      fontFamily: "var(--font-inter), sans-serif",
                      fontSize: `${previewTitleFontSize}px`,
                      color: "#ffffff",
                      opacity: 1,
                      textAlign: "center",
                    }
              }
              className="font-black uppercase tracking-wider leading-tight break-words w-full"
            >
              {eventName || "NAMA EVENT"}
            </h3>
          )}

          {identityConfig.enableEventDesc && eventDesc ? (
            <p
              style={
                identityConfig.typographyEnabled
                  ? {
                      fontFamily: getLaunchFontFamily(identityConfig.descFont),
                      fontSize: `${previewDescFontSize}px`,
                      letterSpacing: identityConfig.descSpacing,
                      color: identityConfig.descColor,
                      opacity: identityConfig.descOpacity / 100,
                      textAlign: identityConfig.descAlign,
                    }
                  : {
                      fontFamily: "var(--font-inter), sans-serif",
                      fontSize: `${previewDescFontSize}px`,
                      color: "#e5e7eb",
                      opacity: 0.9,
                      textAlign: "center",
                    }
              }
              className="uppercase leading-snug break-words w-full"
            >
              {eventDesc}
            </p>
          ) : null}
        </div>

        {renderIdentityLogo("below-title")}

        {identityConfig.buttonsEnabled &&
          identityConfig.btnPos === "below-title" && (
            <div
              className={`${
                isMonitorPreview ? "mt-1.5" : isLandscapePreview ? "mt-2" : "mt-3"
              } flex justify-center w-full`}
            >
              {renderIdentityButtons()}
            </div>
          )}
      </div>

      {/* Bottom Docked Area */}
      <div
        className={`relative z-10 flex flex-col items-center w-full shrink-0 ${
          isMonitorPreview ? "gap-1 pt-1" : isLandscapePreview ? "gap-1.5 pt-1.5" : "gap-2 pt-2"
        }`}
      >
        {identityConfig.buttonsEnabled &&
          identityConfig.btnPos === "bottom" && (
            <div className="w-full flex justify-center">
              {renderIdentityButtons()}
            </div>
          )}
        {renderIdentityLogo("bottom")}
        <div
          className={`${
            isLandscapePreview ? "text-[6px]" : "text-[7px]"
          } text-purple-300/80 font-mono tracking-wider drop-shadow`}
        >
          CEKREKS.ID
        </div>
      </div>
    </div>
  );
}

export function ResultScreenPreviewFrame({
  guestConfig = DEFAULT_GUEST_DOWNLOAD_CONFIG,
  onDownload,
  onNotice,
  className = "w-full h-full",
}: {
  guestConfig?: GuestDownloadConfig;
  onDownload?: (type: "Photo" | "Video") => void;
  onNotice?: (message: string) => void;
  className?: string;
}) {
  const [regenCount, setRegenCount] = useState(0);
  const [currentPhotoIdx, setCurrentPhotoIdx] = useState(0);
  const [isShowingOriginal, setIsShowingOriginal] = useState(false);
  const [resultFlash, setResultFlash] = useState(false);

  const isRightSide =
    guestConfig.actionPlacement === "inside" &&
    guestConfig.insidePosition === "right";

  const notify = (msg: string) => {
    onNotice?.(msg);
  };

  const handlePreviewRegen = () => {
    if (
      guestConfig.maxRegenerateCount > 0 &&
      regenCount >= guestConfig.maxRegenerateCount
    ) {
      notify(
        `Batas maksimal regenerate (${guestConfig.maxRegenerateCount}x) tercapai`
      );
      return;
    }
    setRegenCount((c) => c + 1);
    setIsShowingOriginal(false);
    setCurrentPhotoIdx((idx) => (idx + 1) % SAMPLE_AI_PHOTOS.length);
    setResultFlash(true);
    setTimeout(() => setResultFlash(false), 380);
    notify(
      `Regenerate (${regenCount + 1}${
        guestConfig.maxRegenerateCount > 0
          ? `/${guestConfig.maxRegenerateCount}`
          : ""
      })`
    );
  };

  const handlePreviewPrint = () => {
    const msg =
      isShowingOriginal && guestConfig.printOriginalPhoto
        ? "Mencetak FOTO ORIGINAL..."
        : "Mencetak HASIL AI PHOTO...";
    notify(guestConfig.autoReturnAfterPrint ? `${msg} (Auto-return aktif)` : msg);
  };

  const actionButtons = [
    guestConfig.showRegenerateBtn
      ? {
          key: "regen",
          label: "Regen",
          icon: RefreshCw,
          cls: "bg-purple-600 hover:bg-purple-500 text-white",
          onClick: handlePreviewRegen,
        }
      : null,
    guestConfig.showPrintBtn
      ? {
          key: "print",
          label: "Print",
          icon: Printer,
          cls: "bg-blue-600 hover:bg-blue-500 text-white",
          onClick: handlePreviewPrint,
        }
      : null,
    guestConfig.showVideoBtn
      ? {
          key: "video",
          label: "Video",
          icon: Video,
          cls: "bg-pink-600 hover:bg-pink-500 text-white",
          onClick: () => notify("Memproses AI Motion Video Loop..."),
        }
      : null,
    guestConfig.showOriginalBtn
      ? {
          key: "original",
          label: isShowingOriginal ? "AI" : "Orig",
          icon: Eye,
          cls: isShowingOriginal
            ? "bg-amber-500 text-black"
            : "bg-zinc-800/90 hover:bg-zinc-700 text-white",
          onClick: () => {
            const next = !isShowingOriginal;
            setIsShowingOriginal(next);
            notify(next ? "Menampilkan foto asli" : "Kembali ke hasil AI");
          },
        }
      : null,
    guestConfig.showDownloadBtn
      ? {
          key: "download",
          label: "Save",
          icon: Download,
          cls: "bg-emerald-600 hover:bg-emerald-500 text-white",
          onClick: () => {
            if (onDownload) onDownload("Photo");
            notify(`Mengunduh (.${guestConfig.autoSaveFormat})`);
          },
        }
      : null,
    guestConfig.showShareBtn
      ? {
          key: "share",
          label: "Share",
          icon: Share2,
          cls: "bg-cyan-600 hover:bg-cyan-500 text-white",
          onClick: () => notify("Link foto siap dibagikan!"),
        }
      : null,
  ].filter(Boolean) as {
    key: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    cls: string;
    onClick: () => void;
  }[];

  const renderButtons = () =>
    actionButtons.map((btn) => {
      const IconComp = btn.icon;
      return (
        <button
          key={btn.key}
          type="button"
          onClick={btn.onClick}
          title={btn.label}
          className={`${btn.cls} ${
            isRightSide ? "p-1 w-5 h-5" : "px-1.5 py-1"
          } rounded-md shadow border border-white/15 flex items-center justify-center gap-0.5 text-[7px] font-bold transition-transform active:scale-90 cursor-pointer`}
        >
          <IconComp className="w-2.5 h-2.5 shrink-0" />
          {!isRightSide && <span>{btn.label}</span>}
        </button>
      );
    });

  return (
    <div
      className={`rounded-2xl border border-purple-500/40 overflow-hidden relative transition-all duration-300 flex flex-col justify-between bg-black shadow-2xl ${
        !guestConfig.customBgUrl ? guestConfig.bgClass : ""
      } ${className}`}
    >
      {/* Background Media */}
      {guestConfig.customBgType === "image" && guestConfig.customBgUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={guestConfig.customBgUrl}
          alt="Result Screen Background"
          className="absolute inset-0 w-full h-full object-cover z-0"
        />
      )}
      {guestConfig.customBgType === "video" && guestConfig.customBgUrl && (
        <video
          key={guestConfig.customBgUrl}
          src={guestConfig.customBgUrl}
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover z-0"
        />
      )}

      {/* Background Dimmer */}
      <div
        className="absolute inset-0 bg-black z-0 pointer-events-none transition-opacity duration-200"
        style={{ opacity: guestConfig.resultDimmer / 100 }}
      />

      {/* Camera Flash Effect */}
      <div
        className={`absolute inset-0 bg-white z-40 pointer-events-none transition-opacity duration-300 ${
          resultFlash ? "opacity-90" : "opacity-0"
        }`}
      />

      {/* Kiosk Result Content Wrapper */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-2.5 w-full h-full min-h-0">
        <div
          className="relative flex flex-col items-center justify-center transition-all duration-300"
          style={{
            width: `${guestConfig.resultBoxSize}%`,
            height: `${guestConfig.resultBoxSize}%`,
          }}
        >
          {/* Photo Frame */}
          <div className="relative w-full h-full rounded-xl overflow-hidden shadow-2xl border border-white/20 bg-zinc-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                isShowingOriginal
                  ? SAMPLE_ORIGINAL_PHOTO
                  : SAMPLE_AI_PHOTOS[currentPhotoIdx]
              }
              alt="Result Photo"
              className="w-full h-full object-cover transition-all duration-300"
            />

            {/* Mode Badge */}
            <div className="absolute top-1.5 left-1.5 z-20 bg-black/70 backdrop-blur-md border border-white/15 px-1.5 py-0.5 rounded-full text-[6px] font-bold tracking-wider uppercase text-purple-300">
              {isShowingOriginal ? "ORIGINAL" : "AI RESULT"}
            </div>

            {/* Regen Counter Badge */}
            {guestConfig.showRegenerateBtn &&
              guestConfig.maxRegenerateCount > 0 && (
                <div className="absolute top-1.5 right-1.5 z-20 bg-purple-600/90 px-1.5 py-0.5 rounded-full text-[6px] font-bold text-white">
                  {regenCount}/{guestConfig.maxRegenerateCount}
                </div>
              )}

            {/* QR Code Overlay */}
            {guestConfig.showQrCode && (
              <button
                type="button"
                onClick={() =>
                  notify("QR Code siap dipindai tamu untuk mengunduh foto!")
                }
                title="Simulasi Scan QR"
                className={`absolute right-1.5 z-20 bg-white p-1 rounded-md shadow-md hover:scale-105 transition cursor-pointer ${
                  guestConfig.showRegenerateBtn &&
                  guestConfig.maxRegenerateCount > 0
                    ? "top-6"
                    : "top-1.5"
                }`}
              >
                <svg
                  className="w-4 h-4 text-zinc-900"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M3 3h8v8H3V3zm2 2v4h4V5H5zm8-2h8v8h-8V3zm2 2v4h4V5h-4zM3 13h8v8H3v-8zm2 2v4h4v-4H5zm13-2h3v2h-3v-2zm-5 0h2v3h-2v-3zm3 3h2v2h-2v-2zm2 2h3v3h-3v-3zm-5 1h2v2h-2v-2z" />
                </svg>
              </button>
            )}

            {/* INSIDE BOX ACTION BAR */}
            {guestConfig.actionPlacement === "inside" &&
              actionButtons.length > 0 && (
                <div
                  className={`absolute z-20 p-1.5 flex items-center justify-center gap-1 transition-all ${
                    guestConfig.insidePosition === "bottom"
                      ? "inset-x-0 bottom-0 flex-row flex-wrap bg-gradient-to-t from-black/90 via-black/50 to-transparent"
                      : guestConfig.insidePosition === "top"
                        ? "inset-x-0 top-0 pt-5 flex-row flex-wrap bg-gradient-to-b from-black/90 via-black/50 to-transparent"
                        : "inset-y-0 right-0 flex-col bg-gradient-to-l from-black/85 via-black/40 to-transparent"
                  }`}
                >
                  {renderButtons()}
                </div>
              )}
          </div>

          {/* BELOW BOX ACTION BAR */}
          {guestConfig.actionPlacement === "below" &&
            actionButtons.length > 0 && (
              <div className="w-full pt-1.5 flex items-center justify-center gap-1 flex-wrap shrink-0">
                {renderButtons()}
              </div>
            )}
        </div>
      </div>

      {/* Bottom Neon Accent Line */}
      <div className="relative z-10 h-1 w-14 mx-auto mb-1.5 rounded-full bg-gradient-to-r from-purple-500 via-pink-500 to-blue-500 opacity-80 shrink-0" />
    </div>
  );
}

export default function LivePreviewOverlay({
  eventCode = "",
  previewDevice: controlledDevice,
  setPreviewDevice: setControlledDevice,
  selectedBackground = "tpl-hex",
  backgroundType = "preset",
  backgroundValue,
  eventName = "",
  eventDesc = "",
  identityConfig = DEFAULT_EVENT_IDENTITY_CONFIG,
  screenConfig = DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  customOverlays = [],
  activeOverlayUrl = "",
  activeOverlayName = "",
  activeOverlayDimensions = "",
  isSimulating = false,
  previewView = "live",
  onChangePreviewView,
  startTriggerNonce = 0,
  cancelTriggerNonce = 0,
  onSimulatingChange,
  onVirtualCameraChange,
  onStartSimulation,
  onCancelSimulation,
  onScreenToast,
  activeTab = "identity",
  guestConfig = DEFAULT_GUEST_DOWNLOAD_CONFIG,
  onDownload,
}: LivePreviewOverlayProps) {
  const [internalDevice, setInternalDevice] = useState<PreviewDeviceMode>("mobile");
  const activeDevice = controlledDevice ?? internalDevice;
  const setDevice = setControlledDevice ?? setInternalDevice;

  const effectiveBgValue = backgroundValue ?? selectedBackground;
  const isGuestMode = activeTab === "guest";
  const isScreenMode = activeTab === "screen";

  const [previewToast, setPreviewToast] = useState<string | null>(null);

  const showPreviewToast = (msg: string) => {
    setPreviewToast(msg);
    setTimeout(() => {
      setPreviewToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  // Strictly view-only responsive device sizes matching the preview container
  const getDeviceFrameSizeClass = () => {
    switch (activeDevice) {
      case "tablet":
        return "w-[264px] h-[196px]";
      case "monitor":
        return "w-[276px] h-[156px]";
      case "mobile":
      default:
        return "w-[228px] h-[396px]";
    }
  };

  return (
    <aside className="w-80 flex flex-col bg-[#0b061a] border border-white/10 rounded-2xl p-4 shrink-0 h-full overflow-y-auto">
      {/* Header Live Preview */}
      <div className="flex items-center justify-between mb-3 shrink-0 px-1 gap-2">
        <div className="flex items-center space-x-2 text-gray-400 text-xs font-bold tracking-wider">
          <Monitor className="w-4 h-4" />
          <span>LIVE PREVIEW</span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* View-only Device Size Switcher: Mobile / Tablet / Monitor */}
          <div className="flex items-center bg-[#130d22] border border-white/10 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setDevice("mobile")}
              title="Preview Mobile"
              className={`p-1 rounded transition cursor-pointer ${
                activeDevice === "mobile"
                  ? "bg-[#8b35ff] text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDevice("tablet")}
              title="Preview Tablet"
              className={`p-1 rounded transition cursor-pointer ${
                activeDevice === "tablet"
                  ? "bg-[#8b35ff] text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <Tablet className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDevice("monitor")}
              title="Preview Monitor"
              className={`p-1 rounded transition cursor-pointer ${
                activeDevice === "monitor"
                  ? "bg-[#8b35ff] text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
            </button>
          </div>

          {isScreenMode && (onStartSimulation || onCancelSimulation) && (
            <button
              type="button"
              onClick={isSimulating ? onCancelSimulation : onStartSimulation}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition cursor-pointer ${
                isSimulating
                  ? "bg-rose-600 text-white"
                  : "bg-[#8b35ff] hover:bg-purple-600 text-white"
              }`}
            >
              {isSimulating ? (
                <>
                  <Square className="w-2.5 h-2.5 fill-current" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Play className="w-2.5 h-2.5 fill-current" />
                  <span>Test</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Simulator Container */}
      <div className="flex-1 bg-[#130d22] border border-white/10 rounded-2xl flex flex-col items-center justify-center p-2.5 relative overflow-hidden shadow-inner min-h-[410px]">
        {!isGuestMode && !isScreenMode && (
          <LaunchScreenPreviewFrame
            identityConfig={identityConfig}
            eventName={eventName}
            eventDesc={eventDesc}
            backgroundType={backgroundType}
            backgroundValue={effectiveBgValue}
            layoutMode={activeDevice}
            className={getDeviceFrameSizeClass()}
          />
        )}

        {isScreenMode && (
          <ScreenKonvensionalPreviewFrame
            eventCode={eventCode}
            screenConfig={screenConfig}
            customOverlays={customOverlays}
            activeOverlayUrl={activeOverlayUrl}
            activeOverlayName={activeOverlayName}
            activeOverlayDimensions={activeOverlayDimensions}
            deviceMode={activeDevice}
            previewView={previewView}
            onChangePreviewView={onChangePreviewView}
            startTriggerNonce={startTriggerNonce}
            cancelTriggerNonce={cancelTriggerNonce}
            onSimulatingChange={onSimulatingChange}
            onVirtualCameraChange={onVirtualCameraChange}
            onToast={onScreenToast}
            className={getDeviceFrameSizeClass()}
          />
        )}

        {isGuestMode && (
          <div className="flex flex-col items-center gap-2.5 w-full">
            <ResultScreenPreviewFrame
              guestConfig={guestConfig}
              onDownload={onDownload}
              onNotice={showPreviewToast}
              className={getDeviceFrameSizeClass()}
            />

            {previewToast && (
              <div className="w-full text-center px-2.5 py-1.5 rounded-lg bg-[#0b061a]/95 border border-purple-500/40 text-[10px] text-purple-200">
                {previewToast}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

