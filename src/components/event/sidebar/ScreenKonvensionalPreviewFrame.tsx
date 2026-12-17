"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  Check,
  Download,
  Maximize,
  RotateCcw,
  Settings,
  VideoOff,
  X,
} from "lucide-react";
import {
  DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  type OutputOverlayTemplateItem,
  type OverlayPhotoSlot,
  type ScreenKonvensionalConfig,
} from "@/lib/event-settings-types";
import {
  BUILTIN_SCREEN_TEMPLATES,
  buildCameraFilterCss,
  drawVirtualStudioFrame,
  playWebAudioBeep,
  playWebAudioShutter,
  VIRTUAL_CAMERA_PRESETS,
} from "@/lib/screen-konvensional-helpers";
import { compositeOutputImage } from "@/lib/booth-composite";
import {
  formatSlotAspectLabel,
  getSlotAspectRatio,
  parseOverlayDimensions,
} from "@/lib/overlay-slot-detector";

interface ScreenKonvensionalPreviewFrameProps {
  eventCode?: string;
  screenConfig?: ScreenKonvensionalConfig;
  customOverlays?: OutputOverlayTemplateItem[];
  activeOverlayUrl?: string;
  activeOverlayName?: string;
  activeOverlayDimensions?: string;
  deviceMode?: "mobile" | "tablet" | "monitor";
  containerWidth?: number;
  containerHeight?: number;
  previewView?: "live" | "review";
  onChangePreviewView?: (view: "live" | "review") => void;
  startTriggerNonce?: number;
  cancelTriggerNonce?: number;
  onSimulatingChange?: (running: boolean) => void;
  onVirtualCameraChange?: (isVirtual: boolean) => void;
  onToast?: (
    message: string,
    type?: "info" | "success" | "warning" | "error"
  ) => void;
  className?: string;
}

const FALLBACK_SLOTS: OverlayPhotoSlot[] = [
  { slotIndex: 1, x: 0, y: 0, width: 100, height: 100 },
  { slotIndex: 2, x: 0, y: 0, width: 100, height: 100 },
  { slotIndex: 3, x: 0, y: 0, width: 100, height: 100 },
];

function parseScreenPreviewAspect(
  aspectRatioStr: string,
  orientation: "portrait" | "landscape"
): number {
  const parts = aspectRatioStr.split(":").map(Number);
  if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
    const raw = parts[0] / parts[1];
    if (orientation === "portrait" && raw > 1) return 1 / raw;
    if (orientation === "landscape" && raw < 1) return 1 / raw;
    return raw;
  }
  return orientation === "portrait" ? 3 / 4 : 4 / 3;
}

export default function ScreenKonvensionalPreviewFrame({
  eventCode = "",
  screenConfig = DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  customOverlays = [],
  activeOverlayUrl = "",
  activeOverlayName = "",
  activeOverlayDimensions = "1205x1795 px",
  deviceMode = "mobile",
  containerWidth,
  containerHeight,
  previewView = "live",
  onChangePreviewView,
  startTriggerNonce = 0,
  cancelTriggerNonce = 0,
  onSimulatingChange,
  onVirtualCameraChange,
  onToast,
  className = "w-full h-full",
}: ScreenKonvensionalPreviewFrameProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const virtualCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const reviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const reviewVideoRef = useRef<HTMLVideoElement | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const virtualAnimRef = useRef<number | null>(null);
  const isVirtualRef = useRef<boolean>(false);
  const isSessionRunningRef = useRef<boolean>(false);
  const gifLoopRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const lastHandledStartNonceRef = useRef<number>(startTriggerNonce);
  const lastHandledCancelNonceRef = useRef<number>(cancelTriggerNonce);
  const recordedVideoUrlRef = useRef<string | null>(null);

  const [selectedSlot, setSelectedSlot] = useState<number>(1);
  const [isVirtualFeed, setIsVirtualFeed] = useState<boolean>(false);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [countdownNumber, setCountdownNumber] = useState<number | null>(null);
  const [countdownTotal, setCountdownTotal] = useState<number>(1);
  const [flashActive, setFlashActive] = useState<boolean>(false);
  const [recordingPill, setRecordingPill] = useState<string | null>(null);
  const [currentShotIdx, setCurrentShotIdx] = useState<number>(0);
  const [capturedImages, setCapturedImages] = useState<string[]>([]);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);

  const matchedOverlay = useMemo(() => {
    if (activeOverlayUrl) {
      const found = customOverlays.find((t) => t.url === activeOverlayUrl);
      if (found) return found;
    }
    return customOverlays.find((t) => Boolean(t.favorite));
  }, [activeOverlayUrl, customOverlays]);

  const effectiveOverlayUrl = activeOverlayUrl || matchedOverlay?.url || "";
  const effectiveTemplateName =
    matchedOverlay?.name ||
    activeOverlayName ||
    BUILTIN_SCREEN_TEMPLATES[0].name;
  const effectiveDimensions =
    matchedOverlay?.dimensions || activeOverlayDimensions || "1205x1795 px";

  const templateSlots = useMemo<OverlayPhotoSlot[] | null>(() => {
    if (matchedOverlay?.photoSlots && matchedOverlay.photoSlots.length > 0) {
      return matchedOverlay.photoSlots;
    }
    const matchingBuiltin = BUILTIN_SCREEN_TEMPLATES.find(
      (t) => t.name === effectiveTemplateName
    );
    if (matchingBuiltin) {
      return matchingBuiltin.slots.map((s, idx) => ({
        slotIndex: idx + 1,
        x: s.x * 100,
        y: s.y * 100,
        width: s.w * 100,
        height: s.h * 100,
        rotation: s.rot,
      }));
    }
    return null;
  }, [effectiveTemplateName, matchedOverlay]);

  const activeSlots = templateSlots ?? FALLBACK_SLOTS;
  const totalSlots = activeSlots.length;
  const activeSlot =
    currentShotIdx > 0
      ? Math.min(totalSlots, currentShotIdx)
      : capturedImages.length > 0
        ? Math.min(totalSlots, capturedImages.length + 1)
        : ((selectedSlot - 1) % totalSlots) + 1;

  const parsedDims = useMemo(
    () => parseOverlayDimensions(effectiveDimensions, 1205, 1795),
    [effectiveDimensions]
  );

  const fallbackAspect = parseScreenPreviewAspect(
    screenConfig.aspectRatio,
    screenConfig.orientation
  );

  const getPreviewSlotAspect = useCallback(
    (slotNum: number): number => {
      if (!templateSlots) return fallbackAspect;
      const meta = templateSlots[slotNum - 1];
      if (!meta) return fallbackAspect;
      return getSlotAspectRatio(meta, parsedDims.width, parsedDims.height);
    },
    [fallbackAspect, parsedDims.height, parsedDims.width, templateSlots]
  );

  const activeSlotAspect = getPreviewSlotAspect(activeSlot);
  const slotAspectLabel = formatSlotAspectLabel(activeSlotAspect);

  const containerW =
    containerWidth ??
    (deviceMode === "tablet" ? 264 : deviceMode === "monitor" ? 276 : 228);
  const containerH =
    containerHeight ??
    (deviceMode === "tablet" ? 196 : deviceMode === "monitor" ? 156 : 396);
  const spotH = Math.min(containerH, Math.round(containerW / activeSlotAspect));
  const spotW = Math.round(spotH * activeSlotAspect);

  const cssFilter = useMemo(
    () => buildCameraFilterCss(screenConfig.cameraFilters),
    [screenConfig.cameraFilters]
  );

  const stopCameraResources = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (virtualAnimRef.current !== null) {
      cancelAnimationFrame(virtualAnimRef.current);
      virtualAnimRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopGifLoop = useCallback(() => {
    if (gifLoopRef.current) {
      clearInterval(gifLoopRef.current);
      gifLoopRef.current = null;
    }
  }, []);

  useEffect(() => {
    onSimulatingChange?.(isRunning);
  }, [isRunning, onSimulatingChange]);

  useEffect(() => {
    onVirtualCameraChange?.(isVirtualFeed);
  }, [isVirtualFeed, onVirtualCameraChange]);

  useEffect(() => {
    return () => {
      isSessionRunningRef.current = false;
      stopCameraResources();
      stopGifLoop();
      if (recordedVideoUrlRef.current) {
        URL.revokeObjectURL(recordedVideoUrlRef.current);
        recordedVideoUrlRef.current = null;
      }
    };
  }, [stopCameraResources, stopGifLoop]);

  // Manage webcam or virtual studio canvas feed based on cameraSourceId
  useEffect(() => {
    let cancelled = false;

    const startVirtualLoop = (label: string) => {
      isVirtualRef.current = true;
      setIsVirtualFeed(true);
      const canvas = virtualCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      canvas.width = 480;
      canvas.height = 640;

      let t = 0;
      const renderFrame = () => {
        if (cancelled) return;
        t += 0.03;
        drawVirtualStudioFrame(ctx, canvas.width, canvas.height, t, label);
        virtualAnimRef.current = requestAnimationFrame(renderFrame);
      };
      renderFrame();
    };

    const initCamera = async () => {
      stopCameraResources();
      const sourceId = screenConfig.cameraSourceId || "default";
      const virtualPreset = VIRTUAL_CAMERA_PRESETS.find(
        (v) => v.id === sourceId
      );

      if (sourceId.startsWith("virt-") || virtualPreset) {
        startVirtualLoop(virtualPreset?.name || "Virtual Studio Camera");
        return;
      }

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        startVirtualLoop("Virtual Studio Camera");
        return;
      }

      try {
        const constraints: MediaStreamConstraints = {
          video:
            sourceId !== "default"
              ? {
                  deviceId: { exact: sourceId },
                  width: { ideal: 1280 },
                  height: { ideal: 720 },
                }
              : { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        isVirtualRef.current = false;
        setIsVirtualFeed(false);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) {
          startVirtualLoop("Default Virtual Studio Camera");
        }
      }
    };

    void initCamera();
    return () => {
      cancelled = true;
      stopCameraResources();
    };
  }, [screenConfig.cameraSourceId, stopCameraResources]);

  const captureCurrentCameraFrame = useCallback((): string => {
    const worker = workerCanvasRef.current;
    const videoEl = videoRef.current;
    const virtualCanvas = virtualCanvasRef.current;
    if (!worker) return "";
    const ctx = worker.getContext("2d");
    if (!ctx) return "";

    const useVirtual = isVirtualRef.current || !videoEl || videoEl.readyState < 2;
    const w = useVirtual
      ? virtualCanvas?.width || 480
      : videoEl?.videoWidth || 640;
    const h = useVirtual
      ? virtualCanvas?.height || 640
      : videoEl?.videoHeight || 480;

    worker.width = w;
    worker.height = h;

    ctx.save();
    ctx.filter = cssFilter;
    if (screenConfig.mirrorLive) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    if (useVirtual && virtualCanvas) {
      ctx.drawImage(virtualCanvas, 0, 0, w, h);
    } else if (videoEl) {
      ctx.drawImage(videoEl, 0, 0, w, h);
    }
    ctx.restore();

    return worker.toDataURL("image/jpeg", 0.92);
  }, [cssFilter, screenConfig.mirrorLive]);

  const triggerWhiteFlash = useCallback(() => {
    if (!screenConfig.flashWhite && !screenConfig.whiteScreenFlash) return;
    setFlashActive(true);
    setTimeout(() => setFlashActive(false), 420);
  }, [screenConfig.flashWhite, screenConfig.whiteScreenFlash]);

  const composePhotoReviewCanvas = useCallback(
    async (shots: string[]) => {
      const canvas = reviewCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      if (effectiveOverlayUrl) {
        try {
          const dataUrl = await compositeOutputImage({
            eventCode,
            sourceUrl: shots[0] || "",
            shots,
            outputConfig: {
              aspectRatio: "2:3",
              ratioLabel: "PHOTO PORTRAIT (4R)",
              outputWidth: parsedDims.width,
              outputHeight: parsedDims.height,
              overlayUrl: effectiveOverlayUrl,
              overlayName: effectiveTemplateName,
              overlayDimensions: effectiveDimensions,
              customOverlays,
              photoSlots: activeSlots,
            },
            format: "PNG",
            includeOverlay: true,
          });

          const img = new Image();
          img.onload = () => {
            canvas.width = 600;
            canvas.height = Math.round(
              (600 * img.height) / Math.max(1, img.width)
            );
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          };
          img.src = dataUrl;
          return;
        } catch {
          // Fall back to preset canvas rendering below
        }
      }

      const preset =
        BUILTIN_SCREEN_TEMPLATES.find((t) => t.name === effectiveTemplateName) ??
        BUILTIN_SCREEN_TEMPLATES[0];

      const W = 600;
      const H = 900;
      canvas.width = W;
      canvas.height = H;
      ctx.fillStyle = preset.bgColor;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 2;
      for (let y = 0; y < H; y += 45) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      const loadedImgs = await Promise.all(
        shots.map(
          (src) =>
            new Promise<HTMLImageElement | null>((res) => {
              if (!src) return res(null);
              const img = new Image();
              img.onload = () => res(img);
              img.onerror = () => res(null);
              img.src = src;
            })
        )
      );

      activeSlots.forEach((slot, idx) => {
        const img = loadedImgs[idx % Math.max(1, loadedImgs.length)];
        if (!img) return;
        const sx = (slot.x / 100) * W;
        const sy = (slot.y / 100) * H;
        const sw = (slot.width / 100) * W;
        const sh = (slot.height / 100) * H;

        ctx.save();
        ctx.translate(sx + sw / 2, sy + sh / 2);
        if (slot.rotation) ctx.rotate((slot.rotation * Math.PI) / 180);

        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(0,0,0,0.45)";
        ctx.shadowBlur = 14;
        ctx.fillRect(-sw / 2 - 6, -sh / 2 - 6, sw + 12, sh + 12);
        ctx.shadowBlur = 0;

        const imgRatio = img.width / Math.max(1, img.height);
        const slotRatio = sw / Math.max(1, sh);
        let drawW: number;
        let drawH: number;
        let offsetX: number;
        let offsetY: number;

        if (imgRatio > slotRatio) {
          drawH = img.height;
          drawW = img.height * slotRatio;
          offsetX = (img.width - drawW) / 2;
          offsetY = 0;
        } else {
          drawW = img.width;
          drawH = img.width / slotRatio;
          offsetX = 0;
          offsetY = (img.height - drawH) / 2;
        }

        ctx.drawImage(
          img,
          offsetX,
          offsetY,
          drawW,
          drawH,
          -sw / 2,
          -sh / 2,
          sw,
          sh
        );
        ctx.restore();
      });

      ctx.fillStyle = "#fef08a";
      ctx.font = "italic bold 26px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText(preset.footerLabel, W / 2, H - 34);
    },
    [
      activeSlots,
      customOverlays,
      effectiveDimensions,
      effectiveOverlayUrl,
      effectiveTemplateName,
      eventCode,
      parsedDims.height,
      parsedDims.width,
    ]
  );

  const startAnimatedReviewLoop = useCallback(
    (framesInput: string[], isBoomerang: boolean) => {
      stopGifLoop();
      const canvas = reviewCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      canvas.width = 480;
      canvas.height = 640;

      let frames = [...framesInput];
      if (isBoomerang && frames.length > 2) {
        const reversed = [...frames].slice(1, -1).reverse();
        frames = frames.concat(reversed);
      }

      const imgObjs = frames.map((src) => {
        const im = new Image();
        im.src = src;
        return im;
      });

      let idx = 0;
      const speed = isBoomerang ? 90 : screenConfig.gifSettings.delay || 250;

      gifLoopRef.current = setInterval(() => {
        if (imgObjs.length === 0) return;
        const img = imgObjs[idx];
        if (img && img.complete) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "rgba(147, 51, 234, 0.85)";
          ctx.fillRect(16, 16, isBoomerang ? 125 : 70, 26);
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 12px sans-serif";
          ctx.fillText(isBoomerang ? "∞ BOOMERANG" : "● GIF", 24, 33);
        }
        idx = (idx + 1) % imgObjs.length;
      }, speed);
    },
    [screenConfig.gifSettings.delay, stopGifLoop]
  );

  useEffect(() => {
    if (previewView === "live") {
      stopGifLoop();
      return;
    }

    if (screenConfig.activeMode === "video" && recordedVideoUrl) {
      return;
    }

    if (capturedImages.length === 0) {
      const snap = captureCurrentCameraFrame();
      const simShots = activeSlots.map(() => snap);
      if (screenConfig.activeMode === "gif") {
        startAnimatedReviewLoop(simShots, false);
      } else if (screenConfig.activeMode === "boomerang") {
        startAnimatedReviewLoop(simShots, true);
      } else {
        void composePhotoReviewCanvas(simShots);
      }
    } else if (screenConfig.activeMode === "gif") {
      startAnimatedReviewLoop(capturedImages, false);
    } else if (screenConfig.activeMode === "boomerang") {
      startAnimatedReviewLoop(capturedImages, true);
    } else {
      void composePhotoReviewCanvas(capturedImages);
    }
  }, [
    activeSlots,
    captureCurrentCameraFrame,
    capturedImages,
    composePhotoReviewCanvas,
    previewView,
    recordedVideoUrl,
    screenConfig.activeMode,
    startAnimatedReviewLoop,
    stopGifLoop,
  ]);

  const runCountdown = useCallback((seconds: number): Promise<void> => {
    return new Promise((resolve, reject) => {
      const total = Math.max(1, Math.round(seconds));
      let remaining = total;
      setCountdownTotal(total);
      setCountdownNumber(remaining);
      playWebAudioBeep(660, 0.08);

      const timer = setInterval(() => {
        if (!isSessionRunningRef.current) {
          clearInterval(timer);
          setCountdownNumber(null);
          reject(new Error("cancelled"));
          return;
        }
        remaining -= 1;
        if (remaining > 0) {
          setCountdownNumber(remaining);
          playWebAudioBeep(660, 0.08);
        } else {
          clearInterval(timer);
          setCountdownNumber(null);
          resolve();
        }
      }, 1000);
    });
  }, []);

  const recordRealVideoClip = useCallback(
    (durationSec: number): Promise<string | null> => {
      return new Promise((resolve) => {
        let secLeft = Math.max(1, Math.round(durationSec));
        setRecordingPill(`REC 00:${String(secLeft).padStart(2, "0")}`);

        const virtualCanvas = virtualCanvasRef.current;
        const stream =
          isVirtualRef.current && virtualCanvas
            ? virtualCanvas.captureStream(30)
            : mediaStreamRef.current || virtualCanvas?.captureStream(30) || null;

        let recorder: MediaRecorder | null = null;
        const chunks: Blob[] = [];

        if (stream && typeof MediaRecorder !== "undefined") {
          try {
            recorder = new MediaRecorder(stream);
            activeMediaRecorderRef.current = recorder;
            recorder.ondataavailable = (e) => {
              if (e.data.size > 0) chunks.push(e.data);
            };
            recorder.onstop = () => {
              activeMediaRecorderRef.current = null;
              const blob = new Blob(chunks, { type: "video/webm" });
              const url = URL.createObjectURL(blob);
              if (recordedVideoUrlRef.current) {
                URL.revokeObjectURL(recordedVideoUrlRef.current);
              }
              recordedVideoUrlRef.current = url;
              setRecordedVideoUrl(url);
              resolve(url);
            };
            recorder.start();
          } catch {
            recorder = null;
          }
        }

        const interval = setInterval(() => {
          if (!isSessionRunningRef.current) {
            clearInterval(interval);
            setRecordingPill(null);
            if (recorder && recorder.state !== "inactive") {
              recorder.stop();
            } else {
              resolve(null);
            }
            return;
          }
          secLeft -= 1;
          setRecordingPill(
            `REC 00:${String(Math.max(0, secLeft)).padStart(2, "0")}`
          );
          if (secLeft <= 0) {
            clearInterval(interval);
            setRecordingPill(null);
            if (recorder && recorder.state !== "inactive") {
              recorder.stop();
            } else {
              resolve(null);
            }
          }
        }, 1000);
      });
    },
    []
  );

  const cancelCaptureSession = useCallback(() => {
    isSessionRunningRef.current = false;
    setIsRunning(false);
    setCountdownNumber(null);
    setRecordingPill(null);
    if (
      activeMediaRecorderRef.current &&
      activeMediaRecorderRef.current.state !== "inactive"
    ) {
      activeMediaRecorderRef.current.stop();
    }
  }, []);

  const startCaptureSession = useCallback(async () => {
    if (isSessionRunningRef.current) return;

    stopGifLoop();
    onChangePreviewView?.("live");
    isSessionRunningRef.current = true;
    setIsRunning(true);
    setCapturedImages([]);
    setCurrentShotIdx(0);
    if (recordedVideoUrlRef.current) {
      URL.revokeObjectURL(recordedVideoUrlRef.current);
      recordedVideoUrlRef.current = null;
    }
    setRecordedVideoUrl(null);

    try {
      const mode = screenConfig.activeMode;

      if (mode === "photo") {
        const shots: string[] = [];
        for (let i = 0; i < totalSlots; i++) {
          if (!isSessionRunningRef.current) throw new Error("cancelled");
          setCurrentShotIdx(i + 1);
          const waitSec =
            i === 0
              ? screenConfig.photoSettings.before1
              : screenConfig.photoSettings.beforeOther;
          await runCountdown(waitSec);

          triggerWhiteFlash();
          playWebAudioShutter();
          const imgData = captureCurrentCameraFrame();
          shots.push(imgData);
          setCapturedImages([...shots]);
        }

        await composePhotoReviewCanvas(shots);
        onChangePreviewView?.("review");
        onToast?.(`Sesi Foto (${totalSlots} kotak) selesai!`, "success");
      } else if (mode === "gif") {
        await runCountdown(screenConfig.gifSettings.before1);
        const totalFrames = screenConfig.gifSettings.photosToCapture;
        const frames: string[] = [];

        for (let f = 0; f < totalFrames; f++) {
          if (!isSessionRunningRef.current) throw new Error("cancelled");
          setRecordingPill(`GIF FRAME ${f + 1}/${totalFrames}`);
          triggerWhiteFlash();
          playWebAudioShutter();
          frames.push(captureCurrentCameraFrame());
          setCapturedImages([...frames]);
          await new Promise((r) => setTimeout(r, 450));
        }

        setRecordingPill(null);
        onChangePreviewView?.("review");
        startAnimatedReviewLoop(frames, false);
        onToast?.(
          `GIF Animasi (${totalFrames} frame) berhasil dibuat!`,
          "success"
        );
      } else if (mode === "boomerang") {
        await runCountdown(screenConfig.boomSettings.countdown);
        const durationMs = screenConfig.boomSettings.duration * 1000;
        const frameCount = 10;
        const intervalMs = Math.max(80, durationMs / frameCount);
        const frames: string[] = [];

        setRecordingPill("BOOMERANG REC...");
        for (let f = 0; f < frameCount; f++) {
          if (!isSessionRunningRef.current) throw new Error("cancelled");
          frames.push(captureCurrentCameraFrame());
          await new Promise((r) => setTimeout(r, intervalMs));
        }

        setCapturedImages(frames);
        setRecordingPill(null);
        onChangePreviewView?.("review");
        startAnimatedReviewLoop(frames, true);
        onToast?.("Boomerang Mini Video siap diputar!", "success");
      } else if (mode === "video") {
        await runCountdown(screenConfig.videoSettings.countdown1);
        const videoUrl = await recordRealVideoClip(
          screenConfig.videoSettings.duration
        );
        if (!videoUrl && isSessionRunningRef.current) {
          const snap = captureCurrentCameraFrame();
          const fallbackShots = [snap];
          setCapturedImages(fallbackShots);
          await composePhotoReviewCanvas(fallbackShots);
        }
        onChangePreviewView?.("review");
        onToast?.(
          `Video Clip (${screenConfig.videoSettings.duration} detik) selesai direkam!`,
          "success"
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message === "cancelled") {
        onToast?.("Sesi dibatalkan.", "warning");
      }
    } finally {
      isSessionRunningRef.current = false;
      setIsRunning(false);
      setCountdownNumber(null);
      setCurrentShotIdx(0);
      setRecordingPill(null);
    }
  }, [
    captureCurrentCameraFrame,
    composePhotoReviewCanvas,
    onChangePreviewView,
    onToast,
    recordRealVideoClip,
    runCountdown,
    screenConfig.activeMode,
    screenConfig.boomSettings.countdown,
    screenConfig.boomSettings.duration,
    screenConfig.gifSettings.before1,
    screenConfig.gifSettings.photosToCapture,
    screenConfig.photoSettings.before1,
    screenConfig.photoSettings.beforeOther,
    screenConfig.videoSettings.countdown1,
    screenConfig.videoSettings.duration,
    startAnimatedReviewLoop,
    stopGifLoop,
    totalSlots,
    triggerWhiteFlash,
  ]);

  useEffect(() => {
    if (startTriggerNonce !== lastHandledStartNonceRef.current) {
      lastHandledStartNonceRef.current = startTriggerNonce;
      const timer = setTimeout(() => {
        void startCaptureSession();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [startCaptureSession, startTriggerNonce]);

  useEffect(() => {
    if (cancelTriggerNonce !== lastHandledCancelNonceRef.current) {
      lastHandledCancelNonceRef.current = cancelTriggerNonce;
      const timer = setTimeout(() => {
        cancelCaptureSession();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [cancelCaptureSession, cancelTriggerNonce]);

  const handleRetake = () => {
    stopGifLoop();
    setCapturedImages([]);
    if (recordedVideoUrlRef.current) {
      URL.revokeObjectURL(recordedVideoUrlRef.current);
      recordedVideoUrlRef.current = null;
    }
    setRecordedVideoUrl(null);
    onChangePreviewView?.("live");
    if (!screenConfig.useStartButton) {
      setTimeout(() => {
        void startCaptureSession();
      }, 350);
    }
  };

  const handleSaveOrPrint = () => {
    const link = document.createElement("a");
    if (screenConfig.activeMode === "video" && recordedVideoUrl) {
      link.href = recordedVideoUrl;
      link.download = `photobooth-video-${Date.now()}.webm`;
    } else if (reviewCanvasRef.current) {
      link.href = reviewCanvasRef.current.toDataURL("image/png");
      link.download = `photobooth-preview-${Date.now()}.png`;
    } else {
      return;
    }
    link.click();
    onToast?.("Hasil berhasil diunduh!", "success");
  };

  const rotationDeg =
    screenConfig.rotation === "90"
      ? 90
      : screenConfig.rotation === "180"
        ? 180
        : screenConfig.rotation === "270"
          ? -90
          : 0;

  const videoTransform = `${
    screenConfig.mirrorLive ? "scaleX(-1)" : ""
  } rotate(${rotationDeg}deg)`.trim();
  const fitClass = screenConfig.cropLive ? "object-cover" : "object-contain";

  const idleCountdown =
    screenConfig.activeMode === "photo"
      ? screenConfig.photoSettings.before1
      : screenConfig.activeMode === "gif"
        ? screenConfig.gifSettings.before1
        : screenConfig.activeMode === "boomerang"
          ? screenConfig.boomSettings.countdown
          : screenConfig.videoSettings.countdown1;

  const displayedCountdown = countdownNumber ?? idleCountdown;
  const ringRadius = 42;
  const ringCircumference = ringRadius * 2 * Math.PI;
  const ringStrokeColor = screenConfig.countdownColor || "#ffffff";
  const ringProgressRatio =
    countdownNumber !== null && countdownTotal > 0
      ? countdownNumber / countdownTotal
      : 0.8;
  const ringDashOffset = -(ringCircumference * (1 - ringProgressRatio));
  const isCompactHeight = deviceMode !== "mobile";

  const showThumbs =
    screenConfig.thumbnails &&
    screenConfig.activeMode === "photo" &&
    totalSlots > 0;
  const isRightThumb = screenConfig.thumbPos === "right";

  const compactSlotsStrip = showThumbs ? (
    <div
      className={
        isRightThumb
          ? "absolute right-2 top-1/2 -translate-y-1/2 z-20"
          : "w-full flex justify-center z-20 px-1 shrink-0"
      }
    >
      <div
        className={`inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-white/15 shadow-xl ${
          isRightThumb ? "flex-col" : "max-w-full overflow-x-auto"
        }`}
      >
        {activeSlots.map((slot, idx) => {
          const slotNum = idx + 1;
          const capturedUrl = capturedImages[slotNum - 1];
          const isCompleted = Boolean(capturedUrl);
          const isActive = slotNum === activeSlot && !isCompleted;
          const slotAspect = getPreviewSlotAspect(slotNum);
          const thumbH = deviceMode === "monitor" ? 15 : deviceMode === "tablet" ? 17 : 22;
          const thumbW = Math.max(
            16,
            Math.min(36, Math.round(thumbH * slotAspect))
          );

          return (
            <button
              key={slot.slotIndex ?? slotNum}
              type="button"
              onClick={() => setSelectedSlot(slotNum)}
              style={{ width: `${thumbW}px`, height: `${thumbH}px` }}
              title={`Slot ${slotNum} (${formatSlotAspectLabel(slotAspect)})`}
              className={`shrink-0 rounded-[4px] flex items-center justify-center relative overflow-hidden border text-[7px] font-bold transition-all cursor-pointer ${
                isActive
                  ? "border-white ring-1 ring-purple-400/80 bg-[#52525b] text-white scale-105"
                  : isCompleted
                    ? "border-emerald-400 bg-[#2e3b32] text-white"
                    : "border-white/20 bg-neutral-800/90 text-white/85 hover:bg-neutral-700"
              }`}
            >
              {capturedUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={capturedUrl}
                  alt={`Slot ${slotNum}`}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <span className="relative z-10 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                {slotNum}
              </span>
              {isCompleted && (
                <span className="absolute top-0.5 right-0.5 z-10 w-2.5 h-2.5 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                  <Check className="w-1.5 h-1.5 stroke-[3]" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  const isVideoPlaybackMode =
    screenConfig.activeMode === "video" && Boolean(recordedVideoUrl);

  return (
    <div
      className={`bg-[#121212] text-white border border-white/15 rounded-xl flex flex-col justify-between select-none relative overflow-hidden transition-all duration-300 shadow-2xl ${
        previewView === "live"
          ? isCompactHeight
            ? "p-2"
            : "p-2.5"
          : "p-2.5 bg-gray-950"
      } ${className}`}
    >
      <canvas ref={workerCanvasRef} className="hidden" />

      {/* Flash screen white */}
      <div
        className={`absolute inset-0 bg-white z-40 pointer-events-none transition-opacity duration-300 ${
          flashActive ? "opacity-100" : "opacity-0"
        }`}
      />

      {previewView === "live" && (
        <>
          {/* Live Camera Background Layer (Real Webcam or Virtual Studio Canvas) */}
          {screenConfig.showLive && (
            <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{ transform: videoTransform, filter: cssFilter }}
                className={`w-full h-full transition-all duration-300 ${fitClass} ${
                  isVirtualFeed ? "hidden" : ""
                }`}
              />
              <canvas
                ref={virtualCanvasRef}
                style={{ transform: videoTransform, filter: cssFilter }}
                className={`w-full h-full transition-all duration-300 ${fitClass} ${
                  isVirtualFeed ? "" : "hidden"
                }`}
              />
            </div>
          )}

          {/* Dynamic Full-Height Borderless Spotlight Mask */}
          <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden flex items-center justify-center">
            <div
              style={{
                width: `${spotW}px`,
                height: `${spotH}px`,
                boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.72)",
              }}
              className="transition-all duration-300"
            />
          </div>

          {/* TOP BAR (Persis UI Kiosk & Canvas Interactive Flow) */}
          <header className="w-full flex items-center justify-between gap-1 z-20 shrink-0">
            <div className="flex items-center gap-1 shrink-0">
              <span
                className={`bg-[#080808] border border-[#262626] flex items-center gap-0.5 rounded font-semibold tracking-wider uppercase text-neutral-300 shadow whitespace-nowrap ${
                  isCompactHeight ? "px-1 py-0.5 text-[5.5px]" : "px-1.5 py-1 text-[6px]"
                }`}
              >
                <ArrowLeft className="w-2 h-2 shrink-0" />
                {isCompactHeight && <span>BACK</span>}
              </span>
              {screenConfig.cancelBtn && (
                <button
                  type="button"
                  onClick={cancelCaptureSession}
                  title="Cancel Capture"
                  className={`bg-[#080808] hover:bg-[#1c1c1c] border border-[#262626] flex items-center gap-0.5 rounded font-semibold tracking-wider uppercase text-white shadow cursor-pointer whitespace-nowrap ${
                    isCompactHeight ? "px-1 py-0.5 text-[5.5px]" : "px-1.5 py-1 text-[6px]"
                  }`}
                >
                  <X className="w-2 h-2 text-neutral-300 shrink-0" />
                  <span>CANCEL</span>
                </button>
              )}
            </div>

            {isCompactHeight && (
              <div className="flex-1 min-w-0 flex justify-center px-0.5">
                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#080808]/90 border border-[#262626] text-[5px] font-medium tracking-wider uppercase text-neutral-300 max-w-full overflow-hidden">
                  <span className="shrink-0">
                    {screenConfig.activeMode === "video" &&
                    screenConfig.videoSettings.type === "360"
                      ? "360 VIDEO"
                      : screenConfig.activeMode.toUpperCase()}
                  </span>
                  <span className="text-neutral-600 shrink-0">•</span>
                  <span className="truncate">
                    SHOOT {activeSlot}/{totalSlots} ({slotAspectLabel})
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-center gap-1 shrink-0">
              <span
                className={`bg-[#080808] border border-[#262626] flex items-center gap-0.5 rounded font-semibold tracking-wider uppercase text-white shadow whitespace-nowrap ${
                  isCompactHeight ? "px-1 py-0.5 text-[5.5px]" : "px-1.5 py-1 text-[6px]"
                }`}
              >
                <Maximize className="w-2 h-2 text-neutral-300 shrink-0" />
                {isCompactHeight && <span>FULL SCREEN</span>}
              </span>
              <span
                className={`bg-[#080808] border border-[#262626] flex items-center justify-center rounded text-white shadow ${
                  isCompactHeight ? "p-0.5" : "p-1"
                }`}
              >
                <Settings className="w-2 h-2 text-neutral-300" />
              </span>
            </div>
          </header>

          {/* Top & Right Shoot Strip */}
          {screenConfig.thumbPos === "top" && compactSlotsStrip && (
            <div className="pt-1 z-20">{compactSlotsStrip}</div>
          )}
          {screenConfig.thumbPos === "right" && compactSlotsStrip}

          {/* CENTER COUNTDOWN RING (Persis UI Kiosk & Canvas Interactive Flow) */}
          <main className="flex-1 flex flex-col items-center justify-center relative z-20 min-h-0">
            {!screenConfig.showLive && (
              <div className="mb-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-[6px] text-neutral-400">
                <VideoOff className="w-2 h-2" />
                <span>LIVE VIEW OFF</span>
              </div>
            )}

            {recordingPill && (
              <div className="mb-1.5 px-2.5 py-0.5 rounded-full bg-red-600/90 text-white text-[8px] font-bold flex items-center gap-1 shadow-lg">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                <span>{recordingPill}</span>
              </div>
            )}

            {screenConfig.headerText?.trim() && (
              <div
                className={`font-bold tracking-widest uppercase text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] truncate max-w-[90%] ${
                  deviceMode === "monitor"
                    ? "mb-0.5 text-[6px]"
                    : deviceMode === "tablet"
                      ? "mb-0.5 text-[7px]"
                      : "mb-1 text-[8px]"
                }`}
              >
                {screenConfig.headerText}
              </div>
            )}

            <button
              type="button"
              onClick={() => void startCaptureSession()}
              title="Klik untuk Test Capture"
              className={`relative flex items-center justify-center cursor-pointer group ${
                deviceMode === "monitor"
                  ? "w-11 h-11"
                  : deviceMode === "tablet"
                    ? "w-14 h-14"
                    : "w-20 h-20"
              }`}
            >
              <svg className="w-full h-full" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="transparent"
                  stroke="#1c1c1c"
                  strokeWidth="2.5"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="transparent"
                  stroke={ringStrokeColor}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={`${ringCircumference} ${ringCircumference}`}
                  strokeDashoffset={ringDashOffset}
                  style={{
                    transform: "rotate(-90deg)",
                    transformOrigin: "50% 50%",
                  }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  style={{ color: ringStrokeColor }}
                  className={`${
                    deviceMode === "monitor"
                      ? "text-base"
                      : deviceMode === "tablet"
                        ? "text-lg"
                        : "text-2xl"
                  } font-normal leading-none transition-transform group-hover:scale-105`}
                >
                  {displayedCountdown}
                </span>
                {!screenConfig.autoTrigger && (
                  <span className="text-[5px] uppercase tracking-widest text-neutral-300 mt-0.5">
                    TAP TO START
                  </span>
                )}
              </div>
            </button>

            {screenConfig.useStartButton && !isRunning && (
              <button
                type="button"
                onClick={() => void startCaptureSession()}
                className={`bg-[#a818ff] hover:bg-[#b538ff] active:scale-95 text-[#fef08a] font-normal uppercase shadow-[0_0_14px_rgba(168,24,255,0.6)] transition cursor-pointer ${
                  deviceMode === "monitor"
                    ? "mt-1 px-2.5 py-0.5 rounded text-[6.5px] tracking-[0.1em]"
                    : deviceMode === "tablet"
                      ? "mt-1.5 px-3.5 py-0.5 rounded-md text-[7.5px] tracking-[0.12em]"
                      : "mt-2 px-5 py-1 rounded-lg text-[10px] tracking-[0.14em]"
                }`}
              >
                START
              </button>
            )}
          </main>

          {/* Bottom Shoot Strip jika thumbPos === 'bottom' */}
          {screenConfig.thumbPos === "bottom" && compactSlotsStrip}
        </>
      )}

      {/* VIEW 2: REVIEW & TEMPLATE RESULT SCREEN */}
      {previewView === "review" && (
        <div className="relative w-full h-full flex flex-col justify-between z-20">
          <div className="text-center shrink-0">
            <div className="text-[10px] font-extrabold text-purple-400 tracking-wider uppercase">
              REVIEW YOUR RESULT
            </div>
            <div className="text-[8px] text-gray-400 truncate">
              {effectiveTemplateName} ({totalSlots} Slots)
            </div>
          </div>

          <div className="flex-1 my-1.5 flex items-center justify-center overflow-hidden rounded-lg bg-black/60 border border-white/10 p-1.5 min-h-0">
            <canvas
              ref={reviewCanvasRef}
              className={`max-w-full max-h-full rounded shadow-xl object-contain ${
                isVideoPlaybackMode ? "hidden" : ""
              }`}
            />
            {isVideoPlaybackMode && recordedVideoUrl && (
              <video
                ref={reviewVideoRef}
                src={recordedVideoUrl}
                controls
                loop
                autoPlay
                playsInline
                className="max-w-full max-h-full rounded shadow-xl"
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleRetake}
              className="py-1.5 px-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-[9px] flex items-center justify-center gap-1 transition cursor-pointer"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>RETAKE</span>
            </button>
            <button
              type="button"
              onClick={handleSaveOrPrint}
              className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[9px] flex items-center justify-center gap-1 shadow-lg transition cursor-pointer"
            >
              <Download className="w-2.5 h-2.5" />
              <span>SAVE / PRINT</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
