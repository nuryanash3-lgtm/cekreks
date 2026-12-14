"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import {
  Camera,
  CloudDownload,
  Database,
  Image as ImageIcon,
  Printer,
  ScreenShare,
  Sliders,
  Smartphone,
  Sparkles,
} from "lucide-react";

import EventIdentity from "@/components/event/settings/EventIdentity";
import OutputOverlay from "@/components/event/settings/OutputOverlay";
import ImageModel from "@/components/event/settings/ImageModel";
import RemoteApp from "@/components/event/settings/RemoteApp";
import PrintSettings from "@/components/event/settings/PrintSettings";
import GuestDownload from "@/components/event/settings/GuestDownload";
import DataMaintenance from "@/components/event/settings/DataMaintenance";
import LivePreviewOverlay from "@/components/event/sidebar/LivePreviewOverlay";
import CameraSetup from "@/components/event/settings/CameraSetup";
import ScreenEditor from "@/components/event/settings/ScreenEditor";
import { useRegisterSettingsSave } from "@/components/event/EventSettingsContext";
import {
  DEFAULT_EVENT_IDENTITY_CONFIG,
  DEFAULT_EVENT_OUTPUT_CONFIG,
  DEFAULT_GUEST_DOWNLOAD_CONFIG,
  DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  type EventIdentityConfig,
  type EventSettingsApiResponse,
  getOutputRatioPreset,
  type GuestDownloadConfig,
  type OutputOverlayTemplateItem,
  type ScreenKonvensionalConfig,
} from "@/lib/event-settings-types";

const VALID_MENUS = new Set([
  "identity",
  "output",
  "model",
  "remote",
  "camera",
  "screen",
  "print",
  "guest",
  "data",
]);

export default function EventSettingsPage() {
  const { kode } = useParams<{ kode: string }>();
  const searchParams = useSearchParams();
  const requestedMenu = searchParams.get("menu");
  const validRequestedMenu =
    requestedMenu && VALID_MENUS.has(requestedMenu) ? requestedMenu : null;
  const [selectedMenu, setSelectedMenu] = useState<string | null>(null);
  const activeMenu = selectedMenu ?? validRequestedMenu ?? "identity";
  const setActiveMenu = useCallback((menu: string) => {
    setSelectedMenu(menu);
  }, []);
  const [eventName, setEventName] = useState("");
  const [eventDesc, setEventDesc] = useState("");
  const [isLoadingEvent, setIsLoadingEvent] = useState(() => Boolean(kode));
  const [eventLoadError, setEventLoadError] = useState<string | null>(() =>
    kode ? null : "Kode event tidak ditemukan."
  );

  const [previewMode, setPreviewMode] = useState<"portrait" | "landscape">("portrait");
  const [outputRatio, setOutputRatio] = useState<string>(
    DEFAULT_EVENT_OUTPUT_CONFIG.aspectRatio
  );
  const [isSavingRatio, setIsSavingRatio] = useState(false);
  const [ratioSaveStatus, setRatioSaveStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const ratioSaveReqIdRef = useRef(0);

  // State lengkap Event Identity & UI (termasuk Launch Screen, Typography, Dimmer, Logo, Buttons)
  const [identityConfig, setIdentityConfig] = useState<EventIdentityConfig>({
    ...DEFAULT_EVENT_IDENTITY_CONFIG,
    customBackgrounds: [],
  });

  // State lengkap Screen Konvensional
  const [screenConfig, setScreenConfig] = useState<ScreenKonvensionalConfig>({
    ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
    modesEnabled: { ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG.modesEnabled },
    photoSettings: { ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG.photoSettings },
    gifSettings: { ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG.gifSettings },
    boomSettings: { ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG.boomSettings },
    videoSettings: { ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG.videoSettings },
  });

  // State lengkap Guest Download Page & Result Screen
  const [guestConfig, setGuestConfig] = useState<GuestDownloadConfig>({
    ...DEFAULT_GUEST_DOWNLOAD_CONFIG,
  });

  // State Overlay PNG
  const [overlayUrl, setOverlayUrl] = useState("");
  const [overlayInfo, setOverlayInfo] = useState({
    name: "custom_editor_frame.png",
    dimensions: "1205x1795 px",
  });
  const [customOverlays, setCustomOverlays] = useState<OutputOverlayTemplateItem[]>([]);

  // State Simulasi Capture Screen Konvensional (sinkron dengan LivePreviewOverlay)
  const [isSimulating, setIsSimulating] = useState(false);
  const [countdownValue, setCountdownValue] = useState<number | null>(null);
  const [capturedThumbs, setCapturedThumbs] = useState<string[]>([]);
  const [flashActive, setFlashActive] = useState(false);
  const [sayCheeseActive, setSayCheeseActive] = useState(false);
  const simulationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const simulationTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const idleCountdown =
    screenConfig.activeMode === "photo"
      ? screenConfig.photoSettings.before1
      : screenConfig.activeMode === "gif"
        ? screenConfig.gifSettings.before1
        : screenConfig.activeMode === "boomerang"
          ? screenConfig.boomSettings.countdown
          : screenConfig.videoSettings.countdown1;

  const displayedCountdown = isSimulating
    ? countdownValue ?? idleCountdown
    : idleCountdown;

  const clearSimulationTimers = useCallback(() => {
    if (simulationIntervalRef.current) {
      clearInterval(simulationIntervalRef.current);
      simulationIntervalRef.current = null;
    }
    if (simulationTimeoutRef.current) {
      clearTimeout(simulationTimeoutRef.current);
      simulationTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearSimulationTimers();
    };
  }, [clearSimulationTimers]);

  const cancelSimulation = useCallback(() => {
    clearSimulationTimers();
    setIsSimulating(false);
    setSayCheeseActive(false);
    setFlashActive(false);
    setCountdownValue(null);
  }, [clearSimulationTimers]);

  const startSimulation = useCallback(() => {
    if (isSimulating) return;
    clearSimulationTimers();
    setIsSimulating(true);
    setCapturedThumbs([]);

    let currentShot = 1;
    const totalShots =
      screenConfig.activeMode === "gif"
        ? Math.min(3, screenConfig.gifSettings.photosToCapture)
        : 3;

    const firstDelay =
      screenConfig.activeMode === "photo"
        ? screenConfig.photoSettings.before1
        : screenConfig.activeMode === "gif"
          ? screenConfig.gifSettings.before1
          : screenConfig.activeMode === "boomerang"
            ? screenConfig.boomSettings.countdown
            : screenConfig.videoSettings.countdown1;

    const nextDelay =
      screenConfig.activeMode === "photo"
        ? screenConfig.photoSettings.beforeOther
        : screenConfig.activeMode === "gif"
          ? screenConfig.gifSettings.beforeOther
          : firstDelay;

    const runCountdown = (seconds: number) => {
      setCountdownValue(seconds);
      let current = seconds;

      simulationIntervalRef.current = setInterval(() => {
        current -= 1;
        if (current > 0) {
          setCountdownValue(current);
        } else {
          if (simulationIntervalRef.current) {
            clearInterval(simulationIntervalRef.current);
            simulationIntervalRef.current = null;
          }
          triggerShot();
        }
      }, 1000);
    };

    const triggerShot = () => {
      setSayCheeseActive(true);
      simulationTimeoutRef.current = setTimeout(() => {
        setSayCheeseActive(false);
        if (screenConfig.flashWhite) {
          setFlashActive(true);
          setTimeout(() => setFlashActive(false), 380);
        }

        const thumb =
          "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=150&q=80";
        setCapturedThumbs((prev) => [...prev, thumb]);

        if (currentShot < totalShots) {
          currentShot += 1;
          simulationTimeoutRef.current = setTimeout(() => runCountdown(nextDelay), 700);
        } else {
          setIsSimulating(false);
          setCountdownValue(null);
        }
      }, 650);
    };

    runCountdown(firstDelay);
  }, [clearSimulationTimers, isSimulating, screenConfig]);

  useEffect(() => {
    if (!kode) {
      return;
    }

    let cancelled = false;

    async function loadEventDetails() {
      try {
        const res = await fetch(`/api/events/${encodeURIComponent(kode)}/settings`, {
          cache: "no-store",
        });
        const data = (await res.json().catch(() => null)) as EventSettingsApiResponse | null;

        if (cancelled) return;

        if (!res.ok || !data?.ok || !data.event) {
          setEventLoadError(data?.error || "Gagal memuat data event dari database.");
          return;
        }

        setEventLoadError(null);
        setEventName(data.event.title ?? "");
        setEventDesc(data.event.description ?? "");

        if (data.settings?.identityConfig) {
          setIdentityConfig(data.settings.identityConfig);
        }
        if (data.settings?.outputConfig) {
          const outCfg = data.settings.outputConfig;
          setOutputRatio(outCfg.aspectRatio);
          setPreviewMode(
            outCfg.outputHeight >= outCfg.outputWidth ? "portrait" : "landscape"
          );
          setOverlayUrl(outCfg.overlayUrl || "");
          setOverlayInfo({
            name: outCfg.overlayName || "custom_editor_frame.png",
            dimensions:
              outCfg.overlayDimensions ||
              `${outCfg.outputWidth}x${outCfg.outputHeight} px`,
          });
          setCustomOverlays(outCfg.customOverlays ?? []);
        }
        if (data.settings?.screenEditorConfig) {
          setScreenConfig(data.settings.screenEditorConfig);
        }
        if (data.settings?.guestDownloadConfig) {
          setGuestConfig(data.settings.guestDownloadConfig);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Gagal memuat detail event:", error);
          setEventLoadError("Terjadi kesalahan saat mengambil data event.");
        }
      } finally {
        if (!cancelled) {
          setIsLoadingEvent(false);
        }
      }
    }

    void loadEventDetails();

    return () => {
      cancelled = true;
    };
  }, [kode]);

  const handleSaveSettings = useCallback(async () => {
    if (!kode) {
      return { ok: false, message: "Kode event tidak ditemukan." };
    }
    if (!eventName.trim()) {
      return { ok: false, message: "Nama event tidak boleh kosong." };
    }

    const ratioPreset = getOutputRatioPreset(outputRatio);
    const res = await fetch(`/api/events/${encodeURIComponent(kode)}/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: eventName.trim(),
        description: eventDesc,
        identityConfig,
        outputConfig: {
          aspectRatio: ratioPreset?.ratio ?? DEFAULT_EVENT_OUTPUT_CONFIG.aspectRatio,
          ratioLabel: ratioPreset?.label ?? DEFAULT_EVENT_OUTPUT_CONFIG.ratioLabel,
          outputWidth: ratioPreset?.width ?? DEFAULT_EVENT_OUTPUT_CONFIG.outputWidth,
          outputHeight: ratioPreset?.height ?? DEFAULT_EVENT_OUTPUT_CONFIG.outputHeight,
          overlayUrl,
          overlayName: overlayInfo.name,
          overlayDimensions: overlayInfo.dimensions,
          customOverlays,
        },
        screenEditorConfig: screenConfig,
        guestDownloadConfig: guestConfig,
      }),
    });

    const data = (await res.json().catch(() => null)) as EventSettingsApiResponse | null;
    if (!res.ok || !data?.ok || !data.event) {
      return {
        ok: false,
        message: data?.error || "Gagal menyimpan pengaturan event.",
      };
    }

    setEventName(data.event.title ?? "");
    setEventDesc(data.event.description ?? "");
    if (data.settings?.identityConfig) {
      setIdentityConfig(data.settings.identityConfig);
    }
    if (data.settings?.outputConfig) {
      const savedOut = data.settings.outputConfig;
      setOutputRatio(savedOut.aspectRatio);
      setPreviewMode(
        savedOut.outputHeight >= savedOut.outputWidth ? "portrait" : "landscape"
      );
      setOverlayUrl(savedOut.overlayUrl || "");
      setOverlayInfo({
        name: savedOut.overlayName || "custom_editor_frame.png",
        dimensions:
          savedOut.overlayDimensions ||
          `${savedOut.outputWidth}x${savedOut.outputHeight} px`,
      });
      setCustomOverlays(savedOut.customOverlays ?? []);
    }
    if (data.settings?.screenEditorConfig) {
      setScreenConfig(data.settings.screenEditorConfig);
    }
    if (data.settings?.guestDownloadConfig) {
      setGuestConfig(data.settings.guestDownloadConfig);
    }

    return { ok: true, message: "Pengaturan Event & Screen berhasil disimpan!" };
  }, [
    kode,
    eventName,
    eventDesc,
    identityConfig,
    outputRatio,
    overlayUrl,
    overlayInfo,
    customOverlays,
    screenConfig,
    guestConfig,
  ]);

  useRegisterSettingsSave(handleSaveSettings);

  useEffect(() => {
    if (ratioSaveStatus?.type !== "success") return;
    const timer = setTimeout(() => setRatioSaveStatus(null), 3000);
    return () => clearTimeout(timer);
  }, [ratioSaveStatus]);

  const handleRatioChange = useCallback(
    async (ratio: string, w: number, h: number) => {
      setOutputRatio(ratio);
      setPreviewMode(h >= w ? "portrait" : "landscape");

      if (!kode) return;

      const requestId = ++ratioSaveReqIdRef.current;
      setIsSavingRatio(true);
      setRatioSaveStatus(null);

      try {
        const res = await fetch(`/api/events/${encodeURIComponent(kode)}/settings`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            outputConfig: {
              aspectRatio: ratio,
              outputWidth: w,
              outputHeight: h,
            },
          }),
        });

        const data = (await res.json().catch(() => null)) as EventSettingsApiResponse | null;
        if (requestId !== ratioSaveReqIdRef.current) return;

        if (!res.ok || !data?.ok) {
          setRatioSaveStatus({
            type: "error",
            message: data?.error || "Gagal menyimpan Output Aspect Ratio.",
          });
          return;
        }

        if (data.settings?.outputConfig) {
          const savedOut = data.settings.outputConfig;
          setOutputRatio(savedOut.aspectRatio);
          setPreviewMode(
            savedOut.outputHeight >= savedOut.outputWidth ? "portrait" : "landscape"
          );
        }

        setRatioSaveStatus({
          type: "success",
          message: `Tersimpan (${ratio})`,
        });
      } catch {
        if (requestId !== ratioSaveReqIdRef.current) return;
        setRatioSaveStatus({
          type: "error",
          message: "Gagal terhubung ke server saat menyimpan rasio.",
        });
      } finally {
        if (requestId === ratioSaveReqIdRef.current) {
          setIsSavingRatio(false);
        }
      }
    },
    [kode]
  );

  const sidebarMenus = [
    { id: "identity", name: "EVENT IDENTITY & UI", icon: Sparkles },
    { id: "output", name: "OUTPUT & OVERLAY (PNG)", icon: ImageIcon },
    { id: "model", name: "IMAGE MODEL SETTINGS", icon: Sliders },
    { id: "remote", name: "REMOTE APP", icon: Smartphone },
    { id: "camera", name: "CAMERA SETUP", icon: Camera },
    { id: "screen", name: "SCREEN KONVENSIONAL", icon: ScreenShare },
    { id: "print", name: "PRINT SETTINGS", icon: Printer },
    { id: "guest", name: "GUEST DOWNLOAD PAGE", icon: CloudDownload },
    { id: "data", name: "DATA & MAINTENANCE", icon: Database },
  ];

  const getActiveTitle = () => {
    const current = sidebarMenus.find((m) => m.id === activeMenu);
    return current ? current.name : "SETTINGS";
  };

  // Live preview tampil di tab identity, output, screen, dan guest
  const showLivePreview =
    activeMenu === "identity" ||
    activeMenu === "output" ||
    activeMenu === "screen" ||
    activeMenu === "guest";

  return (
    <>
      <style jsx global>{`
        ::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        ::-webkit-scrollbar-track {
          background: #0b061a;
          border-radius: 8px;
        }
        ::-webkit-scrollbar-thumb {
          background: rgba(141, 53, 255, 0.14);
          border-radius: 8px;
        }
        ::-webkit-scrollbar-thumb:hover {
          background: rgba(139, 53, 255, 0.6);
        }
      `}</style>

      <div className="flex h-[calc(100vh-85px)] w-full bg-[#070312] text-white px-6 pb-6 gap-6 overflow-hidden">
        {/* 1. SIDEBAR KIRI (Menu Navigasi) */}
        <aside className="w-72 flex flex-col bg-[#0b061a] border border-white/10 rounded-2xl p-4 shrink-0 h-full overflow-y-auto">
          <div className="flex items-center space-x-2 text-gray-400 text-xs font-bold tracking-wider mb-4 px-2">
            <span>BOOTH SETTINGS</span>
          </div>

          <nav className="space-y-1">
            {sidebarMenus.map((menu) => {
              const Icon = menu.icon;
              const isActive = activeMenu === menu.id;
              return (
                <button
                  key={menu.id}
                  onClick={() => setActiveMenu(menu.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-semibold tracking-wider transition-all cursor-pointer ${
                    isActive
                      ? "bg-gradient-to-r from-[#8b35ff] to-[#7b2cbf] text-white shadow-[0_0_15px_rgba(139,53,255,0.4)]"
                      : "text-gray-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <Icon className="w-4 h-4" />
                    <span className="text-left">{menu.name}</span>
                  </div>
                  <span>›</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* 2. KONTEN UTAMA TENGAH */}
        <main className="flex-1 flex flex-col bg-[#0b061a] border border-white/10 rounded-2xl p-8 h-full overflow-hidden">
          <div className="flex items-center justify-between mb-6 border-b border-white/10 pb-4 shrink-0">
            <h1 className="text-xl font-bold tracking-wider text-white">
              {getActiveTitle()}
            </h1>
            {kode && (
              <span className="text-xs font-mono font-bold tracking-wider text-purple-300 bg-[#130d22] border border-white/10 px-3 py-1 rounded-lg">
                {eventName ? `${eventName} (${kode})` : kode}
              </span>
            )}
          </div>

          {eventLoadError && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300 shrink-0">
              {eventLoadError}
            </div>
          )}

          <div className="flex-1 overflow-y-auto pr-3">
            {activeMenu === "identity" && (
              <EventIdentity
                eventCode={kode}
                eventName={eventName}
                setEventName={setEventName}
                eventDesc={eventDesc}
                setEventDesc={setEventDesc}
                isLoading={isLoadingEvent}
                identityConfig={identityConfig}
                setIdentityConfig={setIdentityConfig}
              />
            )}
            {activeMenu === "output" && (
              <OutputOverlay
                eventCode={kode}
                selectedRatio={outputRatio}
                overlayUrl={overlayUrl}
                overlayInfo={overlayInfo}
                customOverlays={customOverlays}
                isSavingRatio={isSavingRatio}
                ratioSaveStatus={ratioSaveStatus}
                onCustomOverlaysChange={setCustomOverlays}
                onPersistCustomOverlays={async (nextItems, renamedActive) => {
                  setCustomOverlays(nextItems);
                  if (renamedActive) {
                    setOverlayInfo({
                      name: renamedActive.name,
                      dimensions: renamedActive.dimensions,
                    });
                  }
                  if (!kode) return true;
                  const ratioPreset = getOutputRatioPreset(outputRatio);
                  try {
                    const res = await fetch(
                      `/api/events/${encodeURIComponent(kode)}/settings`,
                      {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          outputConfig: {
                            aspectRatio:
                              ratioPreset?.ratio ??
                              DEFAULT_EVENT_OUTPUT_CONFIG.aspectRatio,
                            outputWidth:
                              ratioPreset?.width ??
                              DEFAULT_EVENT_OUTPUT_CONFIG.outputWidth,
                            outputHeight:
                              ratioPreset?.height ??
                              DEFAULT_EVENT_OUTPUT_CONFIG.outputHeight,
                            customOverlays: nextItems,
                            ...(renamedActive
                              ? {
                                  overlayUrl: renamedActive.url,
                                  overlayName: renamedActive.name,
                                  overlayDimensions: renamedActive.dimensions,
                                }
                              : {}),
                          },
                        }),
                      }
                    );
                    const data = (await res.json().catch(() => null)) as
                      | EventSettingsApiResponse
                      | null;
                    if (res.ok && data?.ok && data.settings?.outputConfig) {
                      setCustomOverlays(data.settings.outputConfig.customOverlays ?? nextItems);
                      return true;
                    }
                    return false;
                  } catch {
                    return false;
                  }
                }}
                onOverlayApplied={(url, name, dims) => {
                  setOverlayUrl(url);
                  setOverlayInfo({ name, dimensions: dims });
                  if (kode) {
                    const ratioPreset = getOutputRatioPreset(outputRatio);
                    void fetch(`/api/events/${encodeURIComponent(kode)}/settings`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        outputConfig: {
                          aspectRatio:
                            ratioPreset?.ratio ??
                            DEFAULT_EVENT_OUTPUT_CONFIG.aspectRatio,
                          outputWidth:
                            ratioPreset?.width ??
                            DEFAULT_EVENT_OUTPUT_CONFIG.outputWidth,
                          outputHeight:
                            ratioPreset?.height ??
                            DEFAULT_EVENT_OUTPUT_CONFIG.outputHeight,
                          overlayUrl: url,
                          overlayName: name,
                          overlayDimensions: dims,
                        },
                      }),
                    }).catch(() => {});
                  }
                }}
                onRatioChange={(ratio, w, h) => {
                  void handleRatioChange(ratio, w, h);
                }}
              />
            )}
            {activeMenu === "model" && <ImageModel />}
            {activeMenu === "remote" && <RemoteApp />}
            {activeMenu === "camera" && <CameraSetup />}
            {activeMenu === "screen" && (
              <ScreenEditor
                config={screenConfig}
                setConfig={setScreenConfig}
                isSimulating={isSimulating}
                onStartSimulation={startSimulation}
                onCancelSimulation={cancelSimulation}
                overlayUrl={overlayUrl}
                onClearOverlay={() => setOverlayUrl("")}
              />
            )}
            {activeMenu === "print" && <PrintSettings />}
            {activeMenu === "guest" && (
              <GuestDownload
                eventCode={kode}
                config={guestConfig}
                setConfig={setGuestConfig}
              />
            )}
            {activeMenu === "data" && <DataMaintenance />}
          </div>
        </main>

        {/* 3. KANAN: SATU LIVE PREVIEW TUNGGAL YANG DINAMIS & REUSABLE */}
        {showLivePreview && (
          <LivePreviewOverlay
            previewMode={previewMode}
            setPreviewMode={setPreviewMode}
            selectedBackground={identityConfig.backgroundValue}
            backgroundType={identityConfig.backgroundType}
            backgroundValue={identityConfig.backgroundValue}
            eventName={eventName}
            eventDesc={eventDesc}
            identityConfig={identityConfig}
            screenConfig={screenConfig}
            isSimulating={isSimulating}
            countdownValue={displayedCountdown}
            capturedThumbs={capturedThumbs}
            flashActive={flashActive}
            sayCheeseActive={sayCheeseActive}
            onStartSimulation={startSimulation}
            onCancelSimulation={cancelSimulation}
            activeTab={activeMenu}
            guestConfig={guestConfig}
            onGuestOrientationChange={(mode) =>
              setGuestConfig((prev) => ({ ...prev, orientation: mode }))
            }
            outputRatio={outputRatio}
            onDownload={(type) => {
              const pattern = guestConfig.filePattern.trim() || "[EventName]_[Nama]";
              const safeEventName = (eventName.trim() || "Event").replace(/\s+/g, "_");
              const ext =
                type === "Photo"
                  ? guestConfig.autoSaveFormat.toLowerCase()
                  : "mp4";
              const fileName = pattern
                .replace("[EventName]", safeEventName)
                .replace("[Nama]", "Guest01");
              alert(`Simulasi unduhan: ${fileName}.${ext}`);
            }}
          />
        )}
      </div>
    </>
  );
}
