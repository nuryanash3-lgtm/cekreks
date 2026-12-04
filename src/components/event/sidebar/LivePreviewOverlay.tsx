"use client";

import { useState } from "react";
import NextImage from "next/image";
import {
  Download,
  Maximize,
  MessageSquare,
  Monitor,
  Play,
  Settings,
  Smartphone,
  Sparkles,
  Square,
  UserCheck,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import {
  DEFAULT_EVENT_IDENTITY_CONFIG,
  DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  type EventIdentityConfig,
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

  // Properti khusus untuk Guest Download Page (Opsional)
  activeTab?: string; // "identity", "output", "screen", "guest"
  headerText?: string;
  subText?: string;
  welcomeEnabled?: boolean;
  popupMessage?: string;
  popupButtonText?: string;
  bgClass?: string;
  customBgUrl?: string | null;
  customBgType?: "image" | "video" | null;
  originalPhotoEnabled?: boolean;
  dlPhotoText?: string;
  dlVideoText?: string;
  layoutStyle?: "neon" | "minimal";
  orientation?: "portrait" | "landscape";
  onOrientationChange?: (mode: "portrait" | "landscape") => void;
  onDownload?: (type: "Photo" | "Video") => void;
}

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
  headerText = "YOUR DIGITAL ART",
  subText = "COROAI PHOTOBOOTH",
  welcomeEnabled = true,
  popupMessage = "Thank you for attending! You can now download your photos.",
  popupButtonText = "Agree & Continue",
  bgClass = "tpl-hex",
  customBgUrl = null,
  customBgType = null,
  originalPhotoEnabled = true,
  dlPhotoText = "DOWNLOAD PHOTO",
  dlVideoText = "DOWNLOAD VIDEO",
  layoutStyle = "neon",
  orientation = "portrait",
  onDownload,
}: LivePreviewOverlayProps) {
  const effectiveBgValue = backgroundValue ?? selectedBackground;
  const isPresetBg = backgroundType === "preset";
  const isGuestMode = activeTab === "guest";
  const isScreenMode = activeTab === "screen";

  const [showPopup, setShowPopup] = useState<boolean>(true);
  const [photoTab, setPhotoTab] = useState<"ai" | "orig">("ai");

  const isNeon = layoutStyle === "neon";
  const isPortrait = isGuestMode ? orientation === "portrait" : previewMode === "portrait";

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

        {!isGuestMode && !isScreenMode && setPreviewMode && (
          <div className="flex items-center bg-[#130d22] border border-white/10 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setPreviewMode("portrait")}
              title="Preview Portrait"
              className={`p-1 rounded transition cursor-pointer ${
                previewMode === "portrait"
                  ? "bg-[#8b35ff] text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <Smartphone className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode("landscape")}
              title="Preview Landscape"
              className={`p-1 rounded transition cursor-pointer ${
                previewMode === "landscape"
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

        {isGuestMode && welcomeEnabled && !showPopup && (
          <button
            type="button"
            onClick={() => setShowPopup(true)}
            title="Tampilkan Welcome Popup"
            className="text-purple-300 hover:text-white transition p-1 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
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

        {/* --- TAMPILAN 3: GUEST DOWNLOAD PAGE MODE --- */}
        {isGuestMode && (
          <div
            className={`rounded-2xl border border-purple-500/40 overflow-hidden relative transition-all duration-300 flex flex-col justify-between p-3.5 shadow-inner ${bgClass} ${getDynamicPreviewStyle()}`}
          >
            {customBgType === "image" && customBgUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={customBgUrl}
                alt="Custom Background"
                className="absolute inset-0 w-full h-full object-cover z-0"
              />
            )}
            {customBgType === "video" && customBgUrl && (
              <video
                src={customBgUrl}
                autoPlay
                loop
                muted
                playsInline
                className="absolute inset-0 w-full h-full object-cover z-0"
              />
            )}
            <div className="absolute inset-0 bg-black/45 z-0 pointer-events-none" />

            {/* Welcome Popup Overlay */}
            {welcomeEnabled && showPopup && (
              <div className="absolute inset-0 z-20 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 transition-opacity duration-200">
                <div
                  className={`rounded-xl p-3 text-center space-y-2 w-full ${
                    isNeon
                      ? "bg-[#14141c] border border-purple-500/70 shadow-[0_0_20px_rgba(168,85,247,0.4)]"
                      : "bg-zinc-900 border border-zinc-700"
                  }`}
                >
                  <div className="w-6 h-6 rounded-full bg-purple-600/20 border border-purple-500/50 flex items-center justify-center mx-auto text-purple-400">
                    <Sparkles className="w-3 h-3" />
                  </div>
                  <p className="text-[9px] text-zinc-200 leading-tight">
                    {popupMessage ||
                      "Thank you for attending! You can now download your photos."}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowPopup(false)}
                    className="w-full py-1 px-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[9px] font-bold tracking-wide transition cursor-pointer"
                  >
                    {popupButtonText || "Agree & Continue"}
                  </button>
                </div>
              </div>
            )}

            {/* Top Header */}
            <div className="relative z-10 text-center pt-0.5">
              <h4 className="font-cyber text-[10px] font-extrabold tracking-wider text-white uppercase drop-shadow">
                {headerText || "YOUR DIGITAL ART"}
              </h4>
              <p className="text-[7px] tracking-widest text-purple-300/90 uppercase font-medium mt-0.5">
                {subText || "COROAI PHOTOBOOTH"}
              </p>
            </div>

            {/* Center Photo Card Mockup */}
            <div className="relative z-10 my-auto flex flex-col items-center justify-center gap-1.5">
              <div
                className={`rounded-xl p-1.5 transition-all ${
                  isPortrait ? "w-24" : "w-20"
                } ${
                  isNeon
                    ? "bg-zinc-950/90 border border-purple-500/60 shadow-[0_0_15px_rgba(168,85,247,0.35)]"
                    : "bg-zinc-900/95 border border-zinc-700"
                }`}
              >
                <div className="flex items-center justify-between px-1 pb-0.5">
                  <span className="text-[5px] font-cyber text-zinc-300 tracking-wider">
                    AI PHOTO
                  </span>
                  <span className="text-[5px] px-1 rounded bg-purple-600/40 text-purple-200">
                    {photoTab === "ai" ? "AI" : "ORIG"}
                  </span>
                </div>
                <div
                  className={`w-full rounded-lg relative overflow-hidden flex items-center justify-center ${
                    isPortrait ? "h-14" : "h-8"
                  } ${
                    photoTab === "ai"
                      ? "bg-gradient-to-tr from-cyan-400 via-purple-500 to-amber-300"
                      : "bg-gradient-to-tr from-zinc-700 via-zinc-600 to-stone-500"
                  }`}
                >
                  {photoTab === "ai" && (
                    <>
                      <div className="absolute -bottom-3 -left-3 w-12 h-12 rounded-full bg-fuchsia-600/60 blur-md" />
                      <div className="absolute -top-3 -right-3 w-10 h-10 rounded-full bg-sky-400/70 blur-md" />
                    </>
                  )}
                  <UserCheck className="w-5 h-5 text-white/90 relative z-10 drop-shadow" />
                </div>

                {originalPhotoEnabled && (
                  <div className="grid grid-cols-2 gap-1 mt-1">
                    <button
                      type="button"
                      onClick={() => setPhotoTab("ai")}
                      className={`py-0.5 text-[5px] font-bold rounded transition cursor-pointer ${
                        photoTab === "ai"
                          ? "bg-purple-600 text-white"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      AI
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoTab("orig")}
                      className={`py-0.5 text-[5px] font-bold rounded transition cursor-pointer ${
                        photoTab === "orig"
                          ? "bg-purple-600 text-white"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      ORIG
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Action Buttons */}
            <div className="relative z-10 space-y-1 pb-0.5">
              <button
                type="button"
                onClick={() => onDownload && onDownload("Photo")}
                className={`w-full py-1 px-2 rounded-lg text-[8px] font-bold tracking-wider uppercase flex items-center justify-center gap-1 transition cursor-pointer ${
                  isNeon
                    ? "bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-[0_0_10px_rgba(168,85,247,0.5)]"
                    : "bg-white text-zinc-950 rounded-md"
                }`}
              >
                <Download className="w-2.5 h-2.5" />
                <span>{dlPhotoText || "DOWNLOAD PHOTO"}</span>
              </button>
              <button
                type="button"
                onClick={() => onDownload && onDownload("Video")}
                className={`w-full py-1 px-2 rounded-lg text-[8px] font-bold tracking-wider uppercase flex items-center justify-center gap-1 transition cursor-pointer ${
                  isNeon
                    ? "bg-zinc-900/90 border border-purple-500/60 text-purple-200"
                    : "bg-zinc-800 border border-zinc-700 text-zinc-200 rounded-md"
                }`}
              >
                <Video className="w-2.5 h-2.5" />
                <span>{dlVideoText || "DOWNLOAD VIDEO"}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
