"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  checkAgentHealth,
  isSupportedDesktopChromium,
  listAgentCameras,
  normalizeAgentUrl,
  queryLoopbackPermission,
} from "./agent-client";
import { AgentDslrProvider } from "./agent-dslr-provider";
import {
  type AgentConnectionConfig,
  type AgentHealthInfo,
  CameraAgentError,
  type CameraSource,
  type CapturedPhotoResult,
  type LnaPermissionState,
  hasAgentSessionGranted,
  loadAgentConnectionConfig,
  loadLastCameraSourceId,
  loadLastCameraSourceLabel,
  markAgentSessionGranted,
  saveAgentConnectionConfig,
  saveLastCameraSourceId,
} from "./types";

function isLoopbackPageOrigin(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}
import { WebcamProvider } from "./webcam-provider";

export type CameraStatusBadge = "DSLR" | "WEBCAM" | "AGENT OFFLINE";

export interface UseCameraControllerOptions {
  enabled: boolean;
  initialWebcamId?: string;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  mirror?: boolean;
  filterCss?: string;
  rotationDeg?: number;
  cropLive?: boolean;
  getTargetAspect?: () => number;
  onNotify?: (message: string) => void;
}

function formatWebcamError(err: unknown): string {
  const name =
    err && typeof err === "object" && "name" in err
      ? String((err as { name?: unknown }).name || "")
      : "";
  const message = err instanceof Error ? err.message : "";

  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Izin kamera ditolak browser. Aktifkan izin kamera di ikon gembok/kamera address bar.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "Tidak ada kamera terdeteksi di sistem (cek kabel USB / Iriun PC / Capture Card).";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Kamera sedang dipakai aplikasi lain (OBS/Zoom/tab lain) atau driver gagal dibuka.";
  }
  if (name === "OverconstrainedError") {
    return "Perangkat kamera terpilih tidak tersedia atau resolusi tidak didukung.";
  }
  if (name === "SecurityError") {
    return "Akses kamera diblokir. Wajib buka lewat https:// atau http://localhost.";
  }
  return message || "Gagal mengakses kamera.";
}

export function useCameraController(options: UseCameraControllerOptions) {
  const {
    enabled,
    initialWebcamId,
    videoRef,
    canvasRef,
    mirror = false,
    filterCss,
    rotationDeg = 0,
    cropLive = true,
    getTargetAspect,
    onNotify,
  } = options;

  const [agentConfig, setAgentConfig] = useState<AgentConnectionConfig>(() =>
    loadAgentConnectionConfig()
  );
  const [lnaPermission, setLnaPermission] =
    useState<LnaPermissionState>("unknown");
  const [agentHealth, setAgentHealth] = useState<AgentHealthInfo | null>(null);
  const [agentOnline, setAgentOnline] = useState<boolean>(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [isConnectingAgent, setIsConnectingAgent] = useState<boolean>(false);

  const [webcamSources, setWebcamSources] = useState<CameraSource[]>([]);
  const [dslrSources, setDslrSources] = useState<CameraSource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string>(() => {
    const saved = loadLastCameraSourceId();
    if (saved) return saved;
    if (initialWebcamId && initialWebcamId !== "default") {
      return `webcam:${initialWebcamId}`;
    }
    return "webcam:default";
  });
  const [selectedSourceLabel, setSelectedSourceLabel] = useState<string>(() =>
    loadLastCameraSourceLabel()
  );
  const [activeWebcamDeviceId, setActiveWebcamDeviceId] = useState<string>("");

  const [isCameraReady, setIsCameraReady] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isScanningDevices, setIsScanningDevices] = useState<boolean>(false);
  const [dslrPreviewStatus, setDslrPreviewStatus] = useState<
    "idle" | "connecting" | "streaming" | "reconnecting" | "error"
  >("idle");

  const browserSupport = useMemo(() => isSupportedDesktopChromium(), []);
  const webcamProviderRef = useRef<WebcamProvider | null>(null);
  const dslrProviderRef = useRef<AgentDslrProvider | null>(null);
  const dslrSourcesCountRef = useRef<number>(0);

  const getWebcamProvider = useCallback(() => {
    if (!webcamProviderRef.current) {
      webcamProviderRef.current = new WebcamProvider();
    }
    return webcamProviderRef.current;
  }, []);

  const allSources = useMemo(
    () => [...webcamSources, ...dslrSources],
    [webcamSources, dslrSources]
  );

  const selectedKind: "webcam" | "dslr" = selectedSourceId.startsWith("dslr:")
    ? "dslr"
    : "webcam";

  const selectedRawId = selectedSourceId.startsWith("dslr:")
    ? selectedSourceId.slice(5)
    : selectedSourceId.startsWith("webcam:")
      ? selectedSourceId.slice(7)
      : selectedSourceId;

  const canAutoQueryAgent = useCallback(
    (cfg: AgentConnectionConfig, perm: LnaPermissionState): boolean => {
      if (!cfg.hasConnectedBefore || !cfg.token || perm === "denied") {
        return false;
      }
      // On localhost/127.0.0.1 Chrome may keep `loopback-network` as `prompt` since page is already loopback
      if (isLoopbackPageOrigin()) {
        return true;
      }
      return (
        perm === "granted" ||
        perm === "unsupported" ||
        hasAgentSessionGranted()
      );
    },
    []
  );

  const refreshAgentCamerasOnly = useCallback(
    async (cfg: AgentConnectionConfig): Promise<CameraSource[]> => {
      if (!cfg.token) {
        setAgentOnline(false);
        setDslrSources([]);
        return [];
      }
      try {
        const health = await checkAgentHealth(cfg.agentUrl);
        const cams = await listAgentCameras(cfg.agentUrl, cfg.token);
        setAgentHealth(health);
        setAgentOnline(true);
        setAgentError(null);
        dslrSourcesCountRef.current = cams.length;
        setDslrSources(cams);
        return cams;
      } catch (err) {
        setAgentOnline(false);
        dslrSourcesCountRef.current = 0;
        setDslrSources([]);
        if (err instanceof CameraAgentError) {
          setAgentError(err.message);
        } else {
          setAgentError("Cekreks Camera Agent tidak terjangkau.");
        }
        return [];
      }
    },
    []
  );

  const refreshDevices = useCallback(
    async (withNotify = false) => {
      if (withNotify) {
        setIsScanningDevices(true);
      }

      try {
        const webcam = getWebcamProvider();
        const webCams = await webcam.list(withNotify);
        setWebcamSources(webCams);

        const perm = await queryLoopbackPermission();
        setLnaPermission(perm);

        let dslrCams: CameraSource[] = [];
        if (canAutoQueryAgent(agentConfig, perm)) {
          dslrCams = await refreshAgentCamerasOnly(agentConfig);
        }

        if (withNotify) {
          const total = webCams.length + dslrCams.length;
          if (total > 0) {
            onNotify?.(
              `${total} kamera terdeteksi (${dslrCams.length} DSLR, ${webCams.length} Webcam).`
            );
          } else {
            onNotify?.(
              "Tidak ada kamera terdeteksi (cek Webcam / Capture Card / Cekreks Agent)."
            );
          }
        }
      } catch (err) {
        if (withNotify) {
          onNotify?.(formatWebcamError(err));
        }
      } finally {
        if (withNotify) {
          setIsScanningDevices(false);
        }
      }
    },
    [
      agentConfig,
      canAutoQueryAgent,
      getWebcamProvider,
      onNotify,
      refreshAgentCamerasOnly,
    ]
  );

  /**
   * User-triggered connection ("Hubungkan DSLR") so Chrome LNA permission
   * prompt appears on user gesture rather than unexpectedly on page load.
   */
  const connectAgent = useCallback(
    async (params: {
      agentUrl: string;
      token: string;
      autoCleanupPhotos?: boolean;
    }): Promise<{ ok: boolean; error?: string; cameras: CameraSource[] }> => {
      const normalizedUrl = normalizeAgentUrl(params.agentUrl);
      const trimmedToken = params.token.trim();

      if (!trimmedToken) {
        const msg = "Token pairing Cekreks Agent wajib diisi.";
        setAgentError(msg);
        return { ok: false, error: msg, cameras: [] };
      }

      setIsConnectingAgent(true);
      setAgentError(null);

      try {
        const health = await checkAgentHealth(normalizedUrl);
        const cams = await listAgentCameras(normalizedUrl, trimmedToken);
        const perm = await queryLoopbackPermission();
        setLnaPermission(perm);

        const nextConfig: AgentConnectionConfig = {
          agentUrl: normalizedUrl,
          token: trimmedToken,
          hasConnectedBefore: true,
          autoCleanupPhotos:
            params.autoCleanupPhotos ?? agentConfig.autoCleanupPhotos,
        };
        saveAgentConnectionConfig(nextConfig);
        markAgentSessionGranted(true);
        setAgentConfig(nextConfig);
        setAgentHealth(health);
        setAgentOnline(true);
        dslrSourcesCountRef.current = cams.length;
        setDslrSources(cams);

        if (cams.length > 0 && !selectedSourceId.startsWith("dslr:")) {
          setSelectedSourceId(cams[0].id);
          setSelectedSourceLabel(cams[0].label);
          saveLastCameraSourceId(cams[0].id, cams[0].label);
        }

        onNotify?.(
          cams.length > 0
            ? `Terhubung ke Agent (${cams.length} kamera DSLR siap).`
            : "Agent terhubung, namun belum ada kamera DSLR terdeteksi."
        );
        return { ok: true, cameras: cams };
      } catch (err) {
        const perm = await queryLoopbackPermission();
        setLnaPermission(perm);
        markAgentSessionGranted(false);
        setAgentOnline(false);
        setDslrSources([]);
        const msg =
          perm === "denied"
            ? "Izin Local Network Access ditolak browser. Aktifkan di Site Settings Chrome lalu coba lagi."
            : err instanceof Error
              ? err.message
              : "Gagal terhubung ke Cekreks Camera Agent.";
        setAgentError(msg);
        return { ok: false, error: msg, cameras: [] };
      } finally {
        setIsConnectingAgent(false);
      }
    },
    [agentConfig.autoCleanupPhotos, onNotify, selectedSourceId]
  );

  const selectCameraSource = useCallback(
    (sourceId: string) => {
      setSelectedSourceId(sourceId);
      const matched = allSources.find((s) => s.id === sourceId);
      if (matched) {
        setSelectedSourceLabel(matched.label);
        saveLastCameraSourceId(sourceId, matched.label);
      } else {
        saveLastCameraSourceId(sourceId);
      }
    },
    [allSources]
  );

  const releaseProviders = useCallback(() => {
    webcamProviderRef.current?.stopPreview();
    dslrProviderRef.current?.stopPreview();
  }, []);

  const stopPreview = useCallback(() => {
    releaseProviders();
    setIsCameraReady(false);
    setDslrPreviewStatus("idle");
  }, [releaseProviders]);

  const startPreview = useCallback(async () => {
    releaseProviders();
    if (!enabled) return;
    await Promise.resolve();
    setCameraError(null);
    setIsCameraReady(false);

    if (selectedKind === "dslr") {
      const canvasEl = canvasRef.current;
      if (!canvasEl) return;

      if (!agentConfig.token) {
        setCameraError(
          "DSLR dipilih tetapi Cekreks Agent belum terhubung. Buka Pengaturan DSLR untuk menghubungkan."
        );
        setDslrPreviewStatus("error");
        return;
      }

      const provider = new AgentDslrProvider({
        agentUrl: agentConfig.agentUrl,
        token: agentConfig.token,
        cameraId: selectedRawId,
        mirror,
        filterCss,
        rotationDeg,
        cropLive,
        onFirstFrame: () => {
          setIsCameraReady(true);
          setAgentOnline(true);
          setCameraError(null);
          if (dslrSourcesCountRef.current === 0) {
            void refreshAgentCamerasOnly(agentConfig);
          }
        },
        onStatusChange: (status, detail) => {
          setDslrPreviewStatus(status);
          if (status === "error" && detail) {
            setCameraError(detail);
          }
        },
      });
      dslrProviderRef.current = provider;
      await provider.startPreview(canvasEl);
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) return;

    const webcam = getWebcamProvider();
    webcam.updateOptions({
      deviceId: selectedRawId || "default",
      mirror,
      filterCss,
      targetAspect: getTargetAspect?.(),
      onActiveDeviceId: (id) => setActiveWebcamDeviceId(id),
      onFallbackDevice: () =>
        onNotify?.("Kamera pilihan gagal diakses, menampilkan kamera default."),
    });

    try {
      await webcam.startPreview(videoEl);
      setIsCameraReady(true);
      setCameraError(null);
      void refreshDevices(false);
    } catch (err) {
      setCameraError(formatWebcamError(err));
      setIsCameraReady(false);
      void refreshDevices(false);
    }
  }, [
    agentConfig,
    canvasRef,
    cropLive,
    enabled,
    filterCss,
    getTargetAspect,
    getWebcamProvider,
    mirror,
    onNotify,
    refreshAgentCamerasOnly,
    refreshDevices,
    releaseProviders,
    rotationDeg,
    selectedKind,
    selectedRawId,
    videoRef,
  ]);

  // Keep dynamic display options synced to active providers without restarting streams
  useEffect(() => {
    dslrProviderRef.current?.updateOptions({
      mirror,
      filterCss,
      rotationDeg,
      cropLive,
    });
    webcamProviderRef.current?.updateOptions({
      mirror,
      filterCss,
      targetAspect: getTargetAspect?.(),
    });
  }, [cropLive, filterCss, getTargetAspect, mirror, rotationDeg]);

  // Check LNA permission and restore agent camera list ONLY if already granted
  useEffect(() => {
    let cancelled = false;
    async function initPermissionAndList() {
      const perm = await queryLoopbackPermission();
      if (cancelled) return;
      setLnaPermission(perm);

      const webcam = getWebcamProvider();
      const webCams = await webcam.list(false).catch(() => []);
      if (!cancelled) {
        setWebcamSources(webCams);
      }

      if (canAutoQueryAgent(agentConfig, perm)) {
        await refreshAgentCamerasOnly(agentConfig);
      }
    }
    void initPermissionAndList();
    return () => {
      cancelled = true;
    };
    // Run once on mount or when agent config changes
  }, [agentConfig, canAutoQueryAgent, getWebcamProvider, refreshAgentCamerasOnly]);

  // Listen to webcam `devicechange`
  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.addEventListener
    ) {
      return;
    }
    const handler = () => {
      void refreshDevices(false);
    };
    navigator.mediaDevices.addEventListener("devicechange", handler);
    return () => {
      navigator.mediaDevices.removeEventListener("devicechange", handler);
    };
  }, [refreshDevices]);

  // Lightweight 5s polling for agent cameras ONLY if already connected & permitted
  useEffect(() => {
    if (!enabled || !canAutoQueryAgent(agentConfig, lnaPermission)) {
      return;
    }
    const interval = setInterval(() => {
      void refreshAgentCamerasOnly(agentConfig);
    }, 5000);
    return () => clearInterval(interval);
  }, [
    agentConfig,
    canAutoQueryAgent,
    enabled,
    lnaPermission,
    refreshAgentCamerasOnly,
  ]);

  // Start / stop preview when source or enabled state changes
  useEffect(() => {
    if (!enabled) {
      releaseProviders();
      return;
    }
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void startPreview();
      }
    });
    return () => {
      cancelled = true;
      releaseProviders();
    };
  }, [enabled, releaseProviders, selectedSourceId, startPreview]);

  /**
   * Captures from the active camera source:
   * - `webcam`: uses `WebcamProvider` (`<video>` canvas capture)
   * - `dslr`: uses `AgentDslrProvider` (throws `CameraAgentError` on failure, NO webcam fallback!)
   */
  const captureFromActiveSource =
    useCallback(async (): Promise<CapturedPhotoResult> => {
      if (selectedKind === "dslr") {
        const provider =
          dslrProviderRef.current ??
          new AgentDslrProvider({
            agentUrl: agentConfig.agentUrl,
            token: agentConfig.token,
            cameraId: selectedRawId,
          });
        provider.updateOptions({
          agentUrl: agentConfig.agentUrl,
          token: agentConfig.token,
          cameraId: selectedRawId,
        });
        return provider.capture();
      }

      const webcam = getWebcamProvider();
      webcam.updateOptions({
        deviceId: selectedRawId || "default",
        mirror,
        filterCss,
        targetAspect: getTargetAspect?.(),
      });
      return webcam.capture();
    }, [
      agentConfig.agentUrl,
      agentConfig.token,
      filterCss,
      getTargetAspect,
      getWebcamProvider,
      mirror,
      selectedKind,
      selectedRawId,
    ]);

  const statusBadge: CameraStatusBadge =
    selectedKind === "dslr"
      ? agentOnline
        ? "DSLR"
        : "AGENT OFFLINE"
      : agentConfig.hasConnectedBefore && !agentOnline
        ? "AGENT OFFLINE"
        : "WEBCAM";

  return {
    agentConfig,
    agentHealth,
    agentOnline,
    agentError,
    isConnectingAgent,
    lnaPermission,
    browserSupport,
    webcamSources,
    dslrSources,
    allSources,
    selectedSourceId,
    selectedSourceLabel,
    selectedKind,
    selectedRawId,
    activeWebcamDeviceId,
    isCameraReady: enabled && isCameraReady,
    cameraError,
    isScanningDevices,
    dslrPreviewStatus: enabled ? dslrPreviewStatus : "idle",
    statusBadge,
    selectCameraSource,
    refreshDevices,
    connectAgent,
    startPreview,
    stopPreview,
    captureFromActiveSource,
    updateAutoCleanup: (enabledVal: boolean) => {
      saveAgentConnectionConfig({ autoCleanupPhotos: enabledVal });
      setAgentConfig((prev) => ({ ...prev, autoCleanupPhotos: enabledVal }));
    },
  };
}
