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
  Smartphone,
  Sparkles,
  Square,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import {
  DEFAULT_EVENT_IDENTITY_CONFIG,
  DEFAULT_GUEST_DOWNLOAD_CONFIG,
  DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  type EventIdentityConfig,
  type GuestDownloadConfig,
  type IdentityBackgroundType,
  type LogoPositionType,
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

interface LivePreviewOverlayProps {
  // Properti untuk Booth Identity & Output
  previewMode: "portrait" | "landscape";
  setPreviewMode?: (mode: "portrait" | "landscape") => void;
  selectedBackground?: string;
  backgroundType?: IdentityBackgroundType;
  backgroundValue?: string;
  overlayUrl?: string;
  eventName?: string;
  eventDesc?: string;
  outputRatio?: string;
  identityConfig?: EventIdentityConfig;

  // Properti khusus untuk Screen Konvensional
  screenConfig?: ScreenKonvensionalConfig;
  isSimulating?: boolean;
  countdownValue?: number;
  capturedThumbs?: string[];
  flashActive?: boolean;
  sayCheeseActive?: boolean;
  onStartSimulation?: () => void;
  onCancelSimulation?: () => void;

  // Properti khusus untuk Guest Download Page (Result Screen / Screen Sharing)
  activeTab?: string; // "identity", "output", "screen", "guest"
  guestConfig?: GuestDownloadConfig;
  onGuestOrientationChange?: (mode: "portrait" | "landscape") => void;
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

export default function LivePreviewOverlay({
  previewMode,
  setPreviewMode,
  selectedBackground = "tpl-hex",
  backgroundType = "preset",
  backgroundValue,
  overlayUrl = "",
  eventName = "",
  eventDesc = "",
  outputRatio = "2:3",
  identityConfig = DEFAULT_EVENT_IDENTITY_CONFIG,
  screenConfig = DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  isSimulating = false,
  countdownValue = 2,
  capturedThumbs = [],
  flashActive = false,
  sayCheeseActive = false,
  onStartSimulation,
  onCancelSimulation,
  activeTab = "identity",
  guestConfig = DEFAULT_GUEST_DOWNLOAD_CONFIG,
  onGuestOrientationChange,
  onDownload,
}: LivePreviewOverlayProps) {
  const effectiveBgValue = backgroundValue ?? selectedBackground;
  const isPresetBg = backgroundType === "preset";
  const isGuestMode = activeTab === "guest";
  const isScreenMode = activeTab === "screen";

  const [regenCount, setRegenCount] = useState(0);
  const [currentPhotoIdx, setCurrentPhotoIdx] = useState(0);
  const [isShowingOriginal, setIsShowingOriginal] = useState(false);
  const [resultFlash, setResultFlash] = useState(false);
  const [previewToast, setPreviewToast] = useState<string | null>(null);

  const showPreviewToast = (msg: string) => {
    setPreviewToast(msg);
    setTimeout(() => {
      setPreviewToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  const isPortrait = isGuestMode
    ? guestConfig.orientation === "portrait"
    : previewMode === "portrait";

  const getDynamicPreviewStyle = () => {
    if (isScreenMode) {
      if (screenConfig.orientation === "landscape") {
        switch (screenConfig.aspectRatio) {
          case "16:9":
            return "w-[266px] h-[150px]";
          case "1:1":
            return "w-[220px] h-[220px]";
          case "3:4":
            return "w-[250px] h-[188px]";
          case "9:16":
          default:
            return "w-[260px] h-[160px]";
        }
      }
      switch (screenConfig.aspectRatio) {
        case "16:9":
          return "w-[260px] h-[150px]";
        case "1:1":
          return "w-[220px] h-[220px]";
        case "3:4":
          return "w-[195px] h-[260px]";
        case "9:16":
        default:
          return "w-[168px] h-[298px]";
      }
    }

    if (!isGuestMode) {
      switch (outputRatio) {
        case "9:16":
          return "w-[164px] h-[290px]";
        case "16:9":
          return "w-[264px] h-[150px]";
        case "2:3":
          return "w-[192px] h-[288px]";
        case "3:2":
          return "w-[256px] h-[170px]";
        case "3:4":
          return "w-[192px] h-[256px]";
        case "4:3":
          return "w-[248px] h-[186px]";
        default:
          return previewMode === "portrait"
            ? "w-[200px] h-[300px]"
            : "w-[260px] h-[173px]";
      }
    }

    return isPortrait ? "w-[200px] h-[300px]" : "w-[260px] h-[173px]";
  };

  const renderIdentityLogo = (slot: LogoPositionType) => {
    if (
      !identityConfig.logoEnabled ||
      !identityConfig.logoUrl ||
      identityConfig.logoPos !== slot
    ) {
      return null;
    }

    const scaledHeight = Math.max(16, Math.round(identityConfig.logoSize * 0.45));
    const justifyClass = getJustifyAlignClass(identityConfig.logoAlign);
    const spacingClass =
      slot === "top" ? "mb-1.5" : slot === "below-title" ? "mt-1.5" : "w-full";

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
        <span className="px-2 py-1 text-[9px] font-bold tracking-[0.18em] text-white uppercase animate-pulse text-center">
          {identityConfig.customStartText || "TAP SCREEN TO START"}
        </span>
      );
    }

    if (identityConfig.launchLayout === "touch-anywhere") {
      return (
        <div className="flex flex-col items-center gap-1 text-gray-200 animate-pulse">
          <Sparkles className="w-4 h-4 text-purple-400" />
          <span className="text-[8px] font-mono tracking-[0.16em] uppercase">
            TOUCH ANYWHERE TO START
          </span>
        </div>
      );
    }

    const sizeClass = getLaunchButtonSizeClasses(identityConfig.btnSize, "preview");
    const widthClass = getLaunchButtonWidthClasses(identityConfig.btnWidth, "preview");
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

    return (
      <>
        <span
          style={{
            backgroundColor: primaryBgRgba,
            color: identityConfig.primaryText,
            borderRadius: radiusStyle,
            border: `${identityConfig.primaryBorder}px solid rgba(255,255,255,0.25)`,
            boxShadow: primaryGlow,
          }}
          className={`${sizeClass} ${widthClass} font-bold tracking-wider uppercase flex items-center justify-center`}
        >
          {identityConfig.launchLabel || "LAUNCH"}
        </span>

        {identityConfig.launchLayout === "launch-gallery" &&
          identityConfig.enableGalleryBtn && (
            <span
              style={{
                backgroundColor: secBgRgba,
                color: identityConfig.secondaryText,
                borderRadius: radiusStyle,
                border: "1px solid rgba(255,255,255,0.2)",
              }}
              className={`${sizeClass} ${widthClass} font-semibold tracking-wider uppercase backdrop-blur-sm flex items-center justify-center`}
            >
              {identityConfig.galleryLabel || "GALLERY"}
            </span>
          )}
      </>
    );
  };

  const titleVerticalAlignClass =
    (identityConfig.typographyEnabled ? identityConfig.titleVPos : "center") === "top"
      ? "justify-start pt-1"
      : (identityConfig.typographyEnabled ? identityConfig.titleVPos : "center") ===
          "bottom"
        ? "justify-end pb-1"
        : "justify-center";

  const previewTitleFontSize = identityConfig.typographyEnabled
    ? Math.max(11, Math.round(identityConfig.titleSize * 0.48))
    : 15;

  const previewDescFontSize = identityConfig.typographyEnabled
    ? Math.max(8, Math.round(identityConfig.descSize * 0.72))
    : 10;

  return (
    <aside className="w-80 flex flex-col bg-[#0b061a] border border-white/10 rounded-2xl p-5 shrink-0 h-full overflow-y-auto">
      {/* Header Live Preview */}
      <div className="flex items-center justify-between mb-4 shrink-0 px-1">
        <div className="flex items-center space-x-2 text-gray-400 text-xs font-bold tracking-wider">
          <Monitor className="w-4 h-4" />
          <span>LIVE PREVIEW</span>
        </div>

        {!isScreenMode && (setPreviewMode || (isGuestMode && onGuestOrientationChange)) && (
          <div className="flex items-center bg-[#130d22] border border-white/10 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() =>
                isGuestMode
                  ? onGuestOrientationChange?.("portrait")
                  : setPreviewMode?.("portrait")
              }
              title="Preview Portrait"
              className={`p-1 rounded transition cursor-pointer ${
                isPortrait
                  ? "bg-[#8b35ff] text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <Smartphone className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() =>
                isGuestMode
                  ? onGuestOrientationChange?.("landscape")
                  : setPreviewMode?.("landscape")
              }
              title="Preview Landscape"
              className={`p-1 rounded transition cursor-pointer ${
                !isPortrait
                  ? "bg-[#8b35ff] text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <Monitor className="w-3 h-3" />
            </button>
          </div>
        )}

        {isScreenMode && (onStartSimulation || onCancelSimulation) && (
          <button
            type="button"
            onClick={isSimulating ? onCancelSimulation : onStartSimulation}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition cursor-pointer ${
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

      {/* Simulator Container */}
      <div className="flex-1 bg-[#130d22] border border-white/10 rounded-2xl flex flex-col items-center justify-center p-4 relative overflow-hidden shadow-inner min-h-[380px]">
        {/* --- TAMPILAN 1: IDENTITY & OUTPUT MODE --- */}
        {!isGuestMode && !isScreenMode && (
          <div
            className={`border border-white/10 rounded-xl p-3 flex flex-col justify-between relative overflow-hidden transition-all duration-300 ease-in-out bg-cover bg-center ${
              isPresetBg ? effectiveBgValue : "bg-black"
            } ${getDynamicPreviewStyle()}`}
          >
            {backgroundType === "image" && effectiveBgValue && (
              <NextImage
                src={effectiveBgValue}
                alt="Custom Event Background"
                fill
                unoptimized
                className="object-cover rounded-xl z-0 pointer-events-none"
              />
            )}
            {backgroundType === "video" && effectiveBgValue && (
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
            {overlayUrl && (
              <NextImage
                src={overlayUrl}
                alt="Custom Overlay Frame"
                fill
                unoptimized
                className="object-fill pointer-events-none z-20 rounded-xl"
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
                className={`w-5 h-5 rounded-md bg-black/55 border border-white/20 flex items-center justify-center text-gray-200 ${
                  identityConfig.enableSettingsBtn ? "opacity-100" : "opacity-0"
                }`}
              >
                <Settings className="w-2.5 h-2.5" />
              </span>
              <span
                className={`w-5 h-5 rounded-md bg-black/55 border border-white/20 flex items-center justify-center text-gray-200 ${
                  identityConfig.enableFullscreenBtn ? "opacity-100" : "opacity-0"
                }`}
              >
                <Maximize className="w-2.5 h-2.5" />
              </span>
            </div>

            {/* Center Content Stack */}
            <div
              className={`relative z-10 flex-1 flex flex-col w-full min-h-0 px-1 py-1 ${titleVerticalAlignClass}`}
            >
              {renderIdentityLogo("top")}

              <div className="space-y-1 w-full">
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
                            fontSize: "15px",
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
                            fontSize: "10px",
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
                  <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 w-full">
                    {renderIdentityButtons()}
                  </div>
                )}
            </div>

            {/* Bottom Docked Area */}
            <div className="relative z-10 flex flex-col items-center gap-1.5 w-full shrink-0">
              {identityConfig.buttonsEnabled &&
                identityConfig.btnPos === "bottom" && (
                  <div className="w-full flex flex-wrap items-center justify-center gap-1.5">
                    {renderIdentityButtons()}
                  </div>
                )}
              {renderIdentityLogo("bottom")}
              <div className="text-[7px] text-purple-300/80 font-mono tracking-wider drop-shadow">
                CEKREKS.ID • {outputRatio}
              </div>
            </div>
          </div>
        )}

        {/* --- TAMPILAN 2: SCREEN KONVENSIONAL MODE --- */}
        {isScreenMode && (
          <div
            className={`bg-[#09090b] border border-white/15 rounded-xl flex flex-col justify-between relative overflow-hidden transition-all duration-300 shadow-2xl ${getDynamicPreviewStyle()}`}
          >
            {/* Flash screen white */}
            <div
              className={`absolute inset-0 bg-white z-40 pointer-events-none transition-opacity duration-300 ${
                flashActive ? "opacity-100" : "opacity-0"
              }`}
            />

            {/* Top Utility Bar */}
            <div className="px-2.5 py-2 flex items-center justify-between z-20 shrink-0 bg-gradient-to-b from-black/70 to-transparent">
              {screenConfig.cancelBtn ? (
                <button
                  type="button"
                  onClick={onCancelSimulation}
                  title="Cancel Capture"
                  className="w-5 h-5 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-gray-200 hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              ) : (
                <span />
              )}
              <span className="text-[8px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-purple-600/30 border border-purple-400/40 text-purple-200">
                {screenConfig.activeMode === "video" &&
                screenConfig.videoSettings.type === "360"
                  ? "360 VIDEO"
                  : screenConfig.activeMode.toUpperCase()}
              </span>
            </div>

            {/* Live Camera Area */}
            <div className="relative flex-1 w-full bg-neutral-900 flex items-center justify-center overflow-hidden min-h-0">
              {screenConfig.showLive ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src="https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80"
                  alt="Capture live view"
                  className={`w-full h-full transition-all duration-300 ${
                    screenConfig.cropLive ? "object-cover" : "object-contain"
                  }`}
                  style={{
                    transform: `${
                      screenConfig.mirrorLive ? "scaleX(-1)" : ""
                    } rotate(${screenConfig.rotation}deg)`,
                  }}
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-1 text-gray-500">
                  <VideoOff className="w-5 h-5" />
                  <span className="text-[8px] font-mono uppercase">LIVE VIEW OFF</span>
                </div>
              )}

              {overlayUrl && (
                <NextImage
                  src={overlayUrl}
                  alt="Frame Overlay"
                  fill
                  unoptimized
                  className="object-fill pointer-events-none z-10"
                />
              )}

              {sayCheeseActive ? (
                <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-20">
                  <span className="text-white font-bold text-xs tracking-widest uppercase animate-pulse">
                    SAY CHEESE!
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onStartSimulation}
                  title="Klik untuk Test Capture"
                  className="absolute z-20 w-11 h-11 rounded-full border-2 flex items-center justify-center cursor-pointer hover:scale-105 transition bg-black/30 backdrop-blur-[1px]"
                  style={{ borderColor: screenConfig.countdownColor }}
                >
                  <span
                    className="text-lg font-bold"
                    style={{ color: screenConfig.countdownColor }}
                  >
                    {countdownValue}
                  </span>
                </button>
              )}
            </div>

            {/* Photo Thumbnails */}
            {screenConfig.thumbnails && (
              <div
                className={`p-2 grid grid-cols-3 gap-1.5 z-20 bg-black/80 shrink-0 ${
                  screenConfig.thumbPos === "top" ? "order-first" : ""
                }`}
              >
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-9 bg-[#1f1f26] rounded flex items-center justify-center text-gray-400 text-[9px] font-bold overflow-hidden border border-white/10"
                  >
                    {capturedThumbs[i - 1] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={capturedThumbs[i - 1]}
                        alt={`Thumb ${i}`}
                        className={`w-full h-full object-cover ${
                          screenConfig.mirrorLive ? "-scale-x-100" : ""
                        }`}
                      />
                    ) : (
                      i
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* --- TAMPILAN 3: GUEST DOWNLOAD PAGE / RESULT SCREEN PREVIEW --- */}
        {isGuestMode && (() => {
          const isRightSide =
            guestConfig.actionPlacement === "inside" &&
            guestConfig.insidePosition === "right";

          const handlePreviewRegen = () => {
            if (
              guestConfig.maxRegenerateCount > 0 &&
              regenCount >= guestConfig.maxRegenerateCount
            ) {
              showPreviewToast(
                `Batas maksimal regenerate (${guestConfig.maxRegenerateCount}x) tercapai`
              );
              return;
            }
            setRegenCount((c) => c + 1);
            setIsShowingOriginal(false);
            setCurrentPhotoIdx((idx) => (idx + 1) % SAMPLE_AI_PHOTOS.length);
            setResultFlash(true);
            setTimeout(() => setResultFlash(false), 380);
            showPreviewToast(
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
            showPreviewToast(
              guestConfig.autoReturnAfterPrint
                ? `${msg} (Auto-return aktif)`
                : msg
            );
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
                  onClick: () =>
                    showPreviewToast("Memproses AI Motion Video Loop..."),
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
                    showPreviewToast(
                      next ? "Menampilkan foto asli" : "Kembali ke hasil AI"
                    );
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
                    showPreviewToast(
                      `Mengunduh (.${guestConfig.autoSaveFormat})`
                    );
                  },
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
            <div className="flex flex-col items-center gap-2.5 w-full">
              <div
                className={`rounded-2xl border border-purple-500/40 overflow-hidden relative transition-all duration-300 flex flex-col justify-between bg-black shadow-2xl ${
                  !guestConfig.customBgUrl ? guestConfig.bgClass : ""
                } ${getDynamicPreviewStyle()}`}
              >
                {/* Background Media */}
                {guestConfig.customBgType === "image" &&
                  guestConfig.customBgUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={guestConfig.customBgUrl}
                      alt="Result Screen Background"
                      className="absolute inset-0 w-full h-full object-cover z-0"
                    />
                  )}
                {guestConfig.customBgType === "video" &&
                  guestConfig.customBgUrl && (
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

                      {overlayUrl && (
                        <NextImage
                          src={overlayUrl}
                          alt="Overlay Frame"
                          fill
                          unoptimized
                          className="object-fill pointer-events-none z-10"
                        />
                      )}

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
                            showPreviewToast(
                              "QR Code siap dipindai tamu untuk mengunduh foto!"
                            )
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

              {/* Simulasi & Feedback */}
              <div className="w-full flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (guestConfig.autoSaveToPc) {
                      showPreviewToast(
                        `Auto-Save Aktif: Tersimpan otomatis (.${guestConfig.autoSaveFormat})`
                      );
                    } else {
                      showPreviewToast("Result screen tampil (Auto-Save OFF)");
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0b061a] hover:bg-purple-950/50 border border-white/10 text-[10px] font-semibold text-purple-200 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Play className="w-2.5 h-2.5 text-purple-400" />
                  <span>Simulasi Sesi Selesai</span>
                </button>

                {previewToast && (
                  <div className="w-full text-center px-2.5 py-1.5 rounded-lg bg-[#0b061a]/95 border border-purple-500/40 text-[10px] text-purple-200">
                    {previewToast}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>
    </aside>
  );
}
