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
import ScreenEditor, {
  type DetectedCameraDevice,
} from "@/components/event/settings/ScreenEditor";
import { useRegisterSettingsSave } from "@/components/event/EventSettingsContext";
import {
  DEFAULT_EVENT_IDENTITY_CONFIG,
  DEFAULT_GUEST_DOWNLOAD_CONFIG,
  DEFAULT_PRINT_SETTINGS_CONFIG,
  DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  type EventIdentityConfig,
  type EventSettingsApiResponse,
  type GuestDownloadConfig,
  type OutputOverlayTemplateItem,
  type PrintSettingsConfig,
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

  const [previewDevice, setPreviewDevice] = useState<"mobile" | "tablet" | "monitor">("mobile");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  // State lengkap Event Identity & UI (termasuk Launch Screen, Typography, Dimmer, Logo, Buttons)
  const [identityConfig, setIdentityConfig] = useState<EventIdentityConfig>({
    ...DEFAULT_EVENT_IDENTITY_CONFIG,
    customBackgrounds: [],
  });
  const [savedSecurityPin, setSavedSecurityPin] = useState<{
    enabled: boolean;
    pin: string;
  }>({
    enabled: DEFAULT_EVENT_IDENTITY_CONFIG.securityPinEnabled,
    pin: DEFAULT_EVENT_IDENTITY_CONFIG.securityPin,
  });

  // State lengkap Screen Konvensional
  const [screenConfig, setScreenConfig] = useState<ScreenKonvensionalConfig>({
    ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
    cameraFilters: { ...DEFAULT_SCREEN_KONVENSIONAL_CONFIG.cameraFilters },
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

  // State lengkap Print Settings
  const [printConfig, setPrintConfig] = useState<PrintSettingsConfig>({
    ...DEFAULT_PRINT_SETTINGS_CONFIG,
    printers: {
      main: { ...DEFAULT_PRINT_SETTINGS_CONFIG.printers.main },
      secondary: { ...DEFAULT_PRINT_SETTINGS_CONFIG.printers.secondary },
    },
  });

  // State Overlay PNG
  const [overlayUrl, setOverlayUrl] = useState("");
  const [overlayInfo, setOverlayInfo] = useState({
    name: "custom_editor_frame.png",
    dimensions: "1205x1795 px",
  });
  const [customOverlays, setCustomOverlays] = useState<OutputOverlayTemplateItem[]>([]);

  // State Simulasi & Kamera Live Preview Screen Konvensional
  const [screenPreviewView, setScreenPreviewView] = useState<"live" | "review">("live");
  const [isSimulating, setIsSimulating] = useState(false);
  const [startTriggerNonce, setStartTriggerNonce] = useState(0);
  const [cancelTriggerNonce, setCancelTriggerNonce] = useState(0);
  const [cameraDevices, setCameraDevices] = useState<DetectedCameraDevice[]>([]);
  const [cameraStatusText, setCameraStatusText] = useState("Ready");
  const [isVirtualCamera, setIsVirtualCamera] = useState(false);
  const [isScanningCameras, setIsScanningCameras] = useState(false);
  const [screenToast, setScreenToast] = useState<{
    message: string;
    type: "info" | "success" | "warning" | "error";
  } | null>(null);
  const screenToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasAutoScannedCamerasRef = useRef(false);

  const showScreenToast = useCallback(
    (
      message: string,
      type: "info" | "success" | "warning" | "error" = "info"
    ) => {
      setScreenToast({ message, type });
      if (screenToastTimerRef.current) {
        clearTimeout(screenToastTimerRef.current);
      }
      screenToastTimerRef.current = setTimeout(() => {
        setScreenToast((prev) => (prev?.message === message ? null : prev));
      }, 3200);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (screenToastTimerRef.current) {
        clearTimeout(screenToastTimerRef.current);
      }
    };
  }, []);

  const handleScanCameras = useCallback(
    async (showNotification = true) => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.enumerateDevices
      ) {
        setCameraStatusText("Virtual Cam Mode");
        setIsVirtualCamera(true);
        if (showNotification) {
          showScreenToast(
            "Browser tidak mendukung enumerasi kamera — menggunakan Virtual Camera Studio.",
            "warning"
          );
        }
        return;
      }

      setIsScanningCameras(true);
      try {
        const tempStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
        tempStream.getTracks().forEach((track) => track.stop());

        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter((d) => d.kind === "videoinput");
        const mapped: DetectedCameraDevice[] =
          videoDevices.length > 0
            ? videoDevices.map((d, idx) => ({
                deviceId: d.deviceId || `cam-${idx}`,
                label: d.label || `Webcam Device #${idx + 1}`,
              }))
            : [{ deviceId: "default", label: "Default Camera" }];

        setCameraDevices(mapped);
        setCameraStatusText(`${videoDevices.length} Hardware Cam Found`);
        setIsVirtualCamera(videoDevices.length === 0);

        if (mapped.length > 0) {
          setScreenConfig((prev) => {
            const existsInHardware = mapped.some(
              (m) => m.deviceId === prev.cameraSourceId
            );
            const isVirtualSelected = prev.cameraSourceId.startsWith("virt-");
            if (
              prev.cameraSourceId === "default" ||
              (!existsInHardware && !isVirtualSelected)
            ) {
              return { ...prev, cameraSourceId: mapped[0].deviceId };
            }
            return prev;
          });
        }

        if (showNotification) {
          showScreenToast(
            `Scan selesai: ${videoDevices.length} kamera fisik terdeteksi!`,
            "success"
          );
        }
      } catch {
        setCameraDevices([]);
        setCameraStatusText("Virtual Cam Mode");
        setIsVirtualCamera(true);
        setScreenConfig((prev) =>
          prev.cameraSourceId === "default"
            ? { ...prev, cameraSourceId: "virt-default" }
            : prev
        );
        if (showNotification) {
          showScreenToast(
            "Izin kamera dibatasi browser — menggunakan Virtual Camera Studio.",
            "warning"
          );
        }
      } finally {
        setIsScanningCameras(false);
      }
    },
    [showScreenToast]
  );

  useEffect(() => {
    if (activeMenu === "screen" && !hasAutoScannedCamerasRef.current) {
      hasAutoScannedCamerasRef.current = true;
      const timer = setTimeout(() => {
        void handleScanCameras(false);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [activeMenu, handleScanCameras]);

  const startSimulation = useCallback(() => {
    setScreenPreviewView("live");
    setStartTriggerNonce((n) => n + 1);
  }, []);

  const cancelSimulation = useCallback(() => {
    setCancelTriggerNonce((n) => n + 1);
  }, []);

  const handleSelectOverlayFromScreen = useCallback(
    (item: OutputOverlayTemplateItem) => {
      setOverlayUrl(item.url);
      setOverlayInfo({
        name: item.name,
        dimensions: item.dimensions || "1205x1795 px",
      });

      const alreadyInList = customOverlays.some(
        (existing) => existing.id === item.id || existing.url === item.url
      );
      const nextCustomOverlays = alreadyInList
        ? customOverlays
        : [item, ...customOverlays];
      if (!alreadyInList) {
        setCustomOverlays(nextCustomOverlays);
      }

      if (kode) {
        void fetch(`/api/events/${encodeURIComponent(kode)}/settings`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            outputConfig: {
              overlayUrl: item.url,
              overlayName: item.name,
              overlayDimensions: item.dimensions || "1205x1795 px",
              customOverlays: nextCustomOverlays,
              ...(item.photoSlots ? { photoSlots: item.photoSlots } : {}),
            },
          }),
        }).catch(() => {});
      }
    },
    [customOverlays, kode]
  );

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
          setSavedSecurityPin({
            enabled: data.settings.identityConfig.securityPinEnabled,
            pin: data.settings.identityConfig.securityPin,
          });
        }
        if (data.settings?.outputConfig) {
          const outCfg = data.settings.outputConfig;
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
        if (data.settings?.printConfig) {
          setPrintConfig(data.settings.printConfig);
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

    const res = await fetch(`/api/events/${encodeURIComponent(kode)}/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: eventName.trim(),
        description: eventDesc,
        identityConfig,
        outputConfig: {
          overlayUrl,
          overlayName: overlayInfo.name,
          overlayDimensions: overlayInfo.dimensions,
          customOverlays,
        },
        screenEditorConfig: screenConfig,
        guestDownloadConfig: guestConfig,
        printConfig,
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
      setSavedSecurityPin({
        enabled: data.settings.identityConfig.securityPinEnabled,
        pin: data.settings.identityConfig.securityPin,
      });
    }
    if (data.settings?.outputConfig) {
      const savedOut = data.settings.outputConfig;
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
    if (data.settings?.printConfig) {
      setPrintConfig(data.settings.printConfig);
    }

    return { ok: true, message: "Pengaturan Event & Screen berhasil disimpan!" };
  }, [
    kode,
    eventName,
    eventDesc,
    identityConfig,
    overlayUrl,
    overlayInfo,
    customOverlays,
    screenConfig,
    guestConfig,
    printConfig,
  ]);

  useRegisterSettingsSave(handleSaveSettings);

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
        <aside
          className={`${
            isSidebarCollapsed ? "w-20" : "w-72"
          } flex flex-col bg-[#0b061a] border border-white/10 rounded-2xl p-4 shrink-0 h-full overflow-y-auto overflow-x-hidden transition-[width] duration-[350ms] ease-[cubic-bezier(0.4,0,0.2,1)] whitespace-nowrap`}
        >
          <div
            className={`flex items-center mb-4 min-h-8 transition-all duration-[350ms] ease-[cubic-bezier(0.4,0,0.2,1)] ${
              isSidebarCollapsed ? "justify-center px-0" : "justify-between px-2"
            }`}
          >
            <span
              className={`text-gray-400 text-xs font-bold tracking-wider uppercase whitespace-nowrap overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
                isSidebarCollapsed
                  ? "opacity-0 w-0 pointer-events-none"
                  : "opacity-100 w-auto"
              }`}
            >
              BOOTH SETTINGS
            </span>

            <button
              type="button"
              onClick={() => setIsSidebarCollapsed((prev) => !prev)}
              aria-label={isSidebarCollapsed ? "Buka Sidebar" : "Tutup Sidebar"}
              aria-expanded={!isSidebarCollapsed}
              title={isSidebarCollapsed ? "Buka Menu" : "Tutup Menu"}
              className="w-8 h-8 rounded-full bg-white/[0.04] hover:bg-white/[0.1] active:scale-95 flex items-center justify-center text-gray-300 hover:text-white transition-all duration-200 shrink-0 cursor-pointer"
            >
              <svg
                className={`w-3 h-3 transition-transform duration-[350ms] ease-[cubic-bezier(0.4,0,0.2,1)] ${
                  isSidebarCollapsed ? "rotate-180" : ""
                }`}
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M16 4l-10 8 10 8V4z" />
              </svg>
            </button>
          </div>

          <nav className="space-y-1">
            {sidebarMenus.map((menu) => {
              const Icon = menu.icon;
              const isActive = activeMenu === menu.id;
              return (
                <button
                  key={menu.id}
                  type="button"
                  onClick={() => setActiveMenu(menu.id)}
                  title={menu.name}
                  aria-label={menu.name}
                  className={`w-full flex items-center py-3 rounded-xl text-xs font-semibold tracking-wider transition-all duration-200 cursor-pointer ${
                    isSidebarCollapsed
                      ? "justify-center px-0"
                      : "justify-between px-3.5"
                  } ${
                    isActive
                      ? "bg-gradient-to-r from-[#8b35ff] to-[#7b2cbf] text-white shadow-[0_0_15px_rgba(139,53,255,0.4)]"
                      : "text-gray-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span
                      className={`text-left overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
                        isSidebarCollapsed
                          ? "opacity-0 w-0 ml-0 whitespace-nowrap pointer-events-none"
                          : "opacity-100 ml-3"
                      }`}
                    >
                      {menu.name}
                    </span>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`shrink-0 overflow-hidden transition-all duration-200 ${
                      isSidebarCollapsed
                        ? "opacity-0 w-0 ml-0 pointer-events-none"
                        : "opacity-100 ml-2"
                    }`}
                  >
                    ›
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* 2. KONTEN UTAMA TENGAH */}
        <main className="flex-1 min-w-0 flex flex-col bg-[#0b061a] border border-white/10 rounded-2xl p-8 h-full overflow-hidden">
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
                overlayUrl={overlayUrl}
                overlayInfo={overlayInfo}
                customOverlays={customOverlays}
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
                  try {
                    const res = await fetch(
                      `/api/events/${encodeURIComponent(kode)}/settings`,
                      {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          outputConfig: {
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
                    void fetch(`/api/events/${encodeURIComponent(kode)}/settings`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        outputConfig: {
                          overlayUrl: url,
                          overlayName: name,
                          overlayDimensions: dims,
                        },
                      }),
                    }).catch(() => {});
                  }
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
                previewView={screenPreviewView}
                setPreviewView={setScreenPreviewView}
                isSimulating={isSimulating}
                onStartSimulation={startSimulation}
                onCancelSimulation={cancelSimulation}
                overlayUrl={overlayUrl}
                overlayInfo={overlayInfo}
                customOverlays={customOverlays}
                onSelectOverlay={handleSelectOverlayFromScreen}
                onClearOverlay={() => setOverlayUrl("")}
                cameraDevices={cameraDevices}
                cameraStatusText={cameraStatusText}
                isVirtualCamera={isVirtualCamera}
                isScanningCameras={isScanningCameras}
                onScanCameras={handleScanCameras}
                onToast={showScreenToast}
              />
            )}
            {activeMenu === "print" && (
              <PrintSettings
                eventCode={kode}
                eventTitle={eventName}
                config={printConfig}
                setConfig={setPrintConfig}
              />
            )}
            {activeMenu === "guest" && (
              <GuestDownload
                eventCode={kode}
                config={guestConfig}
                setConfig={setGuestConfig}
              />
            )}
            {activeMenu === "data" && (
              <DataMaintenance
                eventCode={kode}
                eventTitle={eventName}
                printConfig={printConfig}
                driveShareConfig={guestConfig.driveShare}
                onDriveShareChange={(nextDriveShare) => {
                  setGuestConfig((prev) => ({
                    ...prev,
                    driveShare: nextDriveShare,
                  }));
                }}
                securityPinEnabled={identityConfig.securityPinEnabled}
                securityPin={identityConfig.securityPin}
                savedSecurityPinEnabled={savedSecurityPin.enabled}
                savedSecurityPin={savedSecurityPin.pin}
                onSecurityPinChange={({ enabled, pin }) => {
                  setIdentityConfig((prev) => ({
                    ...prev,
                    securityPinEnabled: enabled,
                    securityPin: pin,
                  }));
                }}
              />
            )}
          </div>
        </main>

        {/* 3. KANAN: SATU LIVE PREVIEW TUNGGAL YANG DINAMIS & REUSABLE */}
        {showLivePreview && (
          <LivePreviewOverlay
            eventCode={kode}
            previewDevice={previewDevice}
            setPreviewDevice={setPreviewDevice}
            selectedBackground={identityConfig.backgroundValue}
            backgroundType={identityConfig.backgroundType}
            backgroundValue={identityConfig.backgroundValue}
            eventName={eventName}
            eventDesc={eventDesc}
            identityConfig={identityConfig}
            screenConfig={screenConfig}
            customOverlays={customOverlays}
            activeOverlayUrl={overlayUrl}
            activeOverlayName={overlayInfo.name}
            activeOverlayDimensions={overlayInfo.dimensions}
            isSimulating={isSimulating}
            previewView={screenPreviewView}
            onChangePreviewView={setScreenPreviewView}
            startTriggerNonce={startTriggerNonce}
            cancelTriggerNonce={cancelTriggerNonce}
            onSimulatingChange={setIsSimulating}
            onVirtualCameraChange={setIsVirtualCamera}
            onStartSimulation={startSimulation}
            onCancelSimulation={cancelSimulation}
            onScreenToast={showScreenToast}
            activeTab={activeMenu}
            guestConfig={guestConfig}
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

      {/* Toast Notification untuk Screen Konvensional */}
      {screenToast && (
        <div className="fixed bottom-5 right-5 z-50 pointer-events-none">
          <div
            className={`px-4 py-2.5 rounded-xl border shadow-xl text-xs font-semibold flex items-center gap-2 ${
              screenToast.type === "success"
                ? "bg-emerald-950/95 border-emerald-500/60 text-emerald-200"
                : screenToast.type === "warning"
                  ? "bg-amber-950/95 border-amber-500/60 text-amber-200"
                  : screenToast.type === "error"
                    ? "bg-red-950/95 border-red-500/60 text-red-200"
                    : "bg-gray-900/95 border-purple-500/60 text-purple-200"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-current" />
            <span>{screenToast.message}</span>
          </div>
        </div>
      )}
    </>
  );
}
