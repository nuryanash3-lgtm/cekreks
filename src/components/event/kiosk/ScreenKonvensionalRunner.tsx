'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Images,
  Infinity as InfinityIcon,
  Maximize,
  Minimize,
  RefreshCw,
  RotateCcw,
  Settings,
  Sliders,
  TriangleAlert,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type {
  CaptureMode,
  OverlayPhotoSlot,
  ScreenKonvensionalConfig,
} from '@/lib/event-settings-types';
import {
  formatSlotAspectLabel,
  getSlotAspectRatio,
} from '@/lib/overlay-slot-detector';
import { buildCameraFilterCss } from '@/lib/screen-konvensional-helpers';

interface ScreenKonvensionalRunnerProps {
  config: ScreenKonvensionalConfig;
  photoSlots?: OverlayPhotoSlot[];
  hasTemplateOverlay?: boolean;
  slotScanError?: string | null;
  outputWidth?: number;
  outputHeight?: number;
  templateName?: string;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onBack?: () => void;
  onComplete: (shots: string[], primaryPhoto: string) => void;
}

const DEFAULT_FALLBACK_SLOTS: OverlayPhotoSlot[] = [
  { slotIndex: 1, x: 0, y: 0, width: 100, height: 100 },
  { slotIndex: 2, x: 0, y: 0, width: 100, height: 100 },
  { slotIndex: 3, x: 0, y: 0, width: 100, height: 100 },
];
const RING_RADIUS = 96;
const RING_CIRCUMFERENCE = RING_RADIUS * 2 * Math.PI;
const DURATION_PRESETS = [2, 3, 5, 10, 15] as const;

const MODE_LABELS: Array<{
  id: CaptureMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'photo', label: 'PHOTO', icon: Camera },
  { id: 'gif', label: 'GIF', icon: Images },
  { id: 'boomerang', label: 'BOOMERANG', icon: InfinityIcon },
  { id: 'video', label: 'VIDEO', icon: Video },
];

function getConfigSlotDuration(
  config: ScreenKonvensionalConfig,
  mode: CaptureMode,
  slot: number
): number {
  const raw =
    mode === 'photo'
      ? slot === 1
        ? config.photoSettings.before1
        : config.photoSettings.beforeOther
      : mode === 'gif'
        ? slot === 1
          ? config.gifSettings.before1
          : config.gifSettings.beforeOther
        : mode === 'boomerang'
          ? config.boomSettings.countdown
          : slot === 1
            ? config.videoSettings.countdown1
            : config.videoSettings.countdownOther;
  return Math.max(1, Number.isFinite(raw) ? Math.round(raw) : 5);
}

function parseConfigAspectRatio(
  aspectRatioStr: string,
  orientation: 'portrait' | 'landscape'
): number {
  const parts = aspectRatioStr.split(':').map(Number);
  if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
    const raw = parts[0] / parts[1];
    if (orientation === 'portrait' && raw > 1) return 1 / raw;
    if (orientation === 'landscape' && raw < 1) return 1 / raw;
    return raw;
  }
  return orientation === 'portrait' ? 3 / 4 : 4 / 3;
}

export default function ScreenKonvensionalRunner({
  config,
  photoSlots,
  hasTemplateOverlay = false,
  slotScanError = null,
  outputWidth = 1205,
  outputHeight = 1795,
  templateName,
  isFullscreen = false,
  onToggleFullscreen,
  onBack,
  onComplete,
}: ScreenKonvensionalRunnerProps) {
  const hasTemplateSlots = Boolean(photoSlots && photoSlots.length > 0);
  const isMissingTemplateSlots = hasTemplateOverlay && !hasTemplateSlots;
  const effectiveSlots = useMemo(
    () =>
      hasTemplateSlots
        ? (photoSlots as OverlayPhotoSlot[])
        : isMissingTemplateSlots
          ? []
          : DEFAULT_FALLBACK_SLOTS,
    [hasTemplateSlots, isMissingTemplateSlots, photoSlots]
  );
  const totalSlots = effectiveSlots.length;
  const fallbackAspectRatio = parseConfigAspectRatio(
    config.aspectRatio,
    config.orientation
  );

  const enabledModes = MODE_LABELS.filter((m) => config.modesEnabled[m.id]);
  const initialMode = config.modesEnabled[config.activeMode]
    ? config.activeMode
    : enabledModes[0]?.id ?? 'photo';

  const [selectedMode, setSelectedMode] = useState<CaptureMode>(initialMode);
  const [durationOverride, setDurationOverride] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [autoNext, setAutoNext] = useState<boolean>(true);

  const shouldWaitForStartButton = Boolean(config.useStartButton);
  const [activeSlot, setActiveSlot] = useState<number>(1);
  const [slotPhotos, setSlotPhotos] = useState<Record<number, string>>({});
  const [isRunning, setIsRunning] = useState<boolean>(
    Boolean(config.autoTrigger) && !shouldWaitForStartButton && !isMissingTemplateSlots
  );
  const [isCancelled, setIsCancelled] = useState<boolean>(false);
  const [statusLabel, setStatusLabel] = useState<string>(
    config.autoTrigger && !shouldWaitForStartButton ? '' : 'TAP TO START'
  );

  const initialDuration = getConfigSlotDuration(config, initialMode, 1);
  const [totalDuration, setTotalDuration] = useState<number>(initialDuration);
  const [remainingTime, setRemainingTime] = useState<number>(initialDuration);

  const [isCameraReady, setIsCameraReady] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraDevices, setCameraDevices] = useState<
    Array<{ deviceId: string; label: string }>
  >([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>(
    () => config.cameraSourceId || 'default'
  );
  const [activeDeviceId, setActiveDeviceId] = useState<string>('');
  const [isScanningDevices, setIsScanningDevices] = useState<boolean>(false);
  const [isFlashing, setIsFlashing] = useState<boolean>(false);

  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [tempDuration, setTempDuration] = useState<number>(initialDuration);
  const [tempSound, setTempSound] = useState<boolean>(true);
  const [tempAutoNext, setTempAutoNext] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const nextSlotTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoCompleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const remainingRef = useRef<number>(initialDuration);
  const totalDurationRef = useRef<number>(initialDuration);
  const lastTickSecondRef = useRef<number>(initialDuration);
  const lastTimestampRef = useRef<number | null>(null);
  const wasRunningBeforeSettingsRef = useRef<boolean>(false);
  const slotPhotosRef = useRef<Record<number, string>>({});

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2500);
  }, []);

  const clearActionTimers = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (nextSlotTimerRef.current) {
      clearTimeout(nextSlotTimerRef.current);
      nextSlotTimerRef.current = null;
    }
    if (autoCompleteTimerRef.current) {
      clearTimeout(autoCompleteTimerRef.current);
      autoCompleteTimerRef.current = null;
    }
  }, []);

  const playBeep = useCallback(
    (frequency = 520, duration = 0.07, type: OscillatorType = 'sine') => {
      if (!soundEnabled) return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + duration);
      } catch {
        // Ignore audio autoplay blocks
      }
    },
    [soundEnabled]
  );

  const stopCamera = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraReady(false);
  }, []);

  const formatCameraError = useCallback((err: unknown): string => {
    const name =
      err && typeof err === 'object' && 'name' in err
        ? String((err as { name?: unknown }).name || '')
        : '';
    const message = err instanceof Error ? err.message : '';

    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'Izin kamera ditolak browser. Aktifkan izin kamera di ikon gembok/kamera address bar.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'Tidak ada kamera terdeteksi di sistem (cek kabel USB / Iriun PC / Capture Card).';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'Kamera sedang dipakai aplikasi lain (OBS/Zoom/tab lain) atau driver gagal dibuka.';
    }
    if (name === 'OverconstrainedError') {
      return 'Perangkat kamera terpilih tidak tersedia atau resolusi tidak didukung.';
    }
    if (name === 'SecurityError') {
      return 'Akses kamera diblokir. Wajib buka lewat https:// atau http://localhost.';
    }
    return message || 'Gagal mengakses kamera.';
  }, []);

  const acquireCameraStream = useCallback(
    async (
      sourceId: string
    ): Promise<{ stream: MediaStream; usedFallback: boolean }> => {
      const useExactDevice = Boolean(
        sourceId && sourceId !== 'default' && !sourceId.startsWith('virt-')
      );

      const attempts: Array<{
        constraints: MediaStreamConstraints;
        isFallback: boolean;
      }> = [];

      if (useExactDevice) {
        attempts.push(
          {
            constraints: {
              video: {
                deviceId: { exact: sourceId },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
              },
              audio: false,
            },
            isFallback: false,
          },
          {
            constraints: {
              video: {
                deviceId: { exact: sourceId },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
              audio: false,
            },
            isFallback: false,
          },
          {
            constraints: {
              video: { deviceId: { exact: sourceId } },
              audio: false,
            },
            isFallback: false,
          }
        );
      }

      attempts.push(
        {
          constraints: {
            video: { width: { ideal: 1920 }, height: { ideal: 1080 } },
            audio: false,
          },
          isFallback: useExactDevice,
        },
        {
          constraints: {
            video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          },
          isFallback: useExactDevice,
        },
        {
          constraints: {
            video: true,
            audio: false,
          },
          isFallback: useExactDevice,
        }
      );

      let lastError: unknown = null;
      for (const attempt of attempts) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia(
            attempt.constraints
          );
          return { stream, usedFallback: attempt.isFallback };
        } catch (err) {
          lastError = err;
          const errName =
            err && typeof err === 'object' && 'name' in err
              ? String((err as { name?: unknown }).name || '')
              : '';
          // Jangan ulangi jika izin memang ditolak browser
          if (
            errName === 'NotAllowedError' ||
            errName === 'PermissionDeniedError' ||
            errName === 'SecurityError'
          ) {
            throw err;
          }
        }
      }

      throw lastError ?? new Error('Gagal mengakses kamera.');
    },
    []
  );

  const refreshCameraDevices = useCallback(
    async (withNotify = false) => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.enumerateDevices
      ) {
        if (withNotify) {
          showToast(
            'Akses kamera tidak tersedia (wajib https:// atau http://localhost).'
          );
        }
        return;
      }

      if (withNotify) {
        setIsScanningDevices(true);
      }

      try {
        let allDevices = await navigator.mediaDevices.enumerateDevices();
        let rawVideoInputs = allDevices.filter((d) => d.kind === 'videoinput');
        let selectableDevices = rawVideoInputs.filter((d) => Boolean(d.deviceId));

        // Jika belum punya izin atau label/deviceId kosong dan tidak ada stream aktif, minta izin sebentar
        const needsPermissionUnlock =
          selectableDevices.length === 0 ||
          selectableDevices.every((d) => !d.label);
        if (
          withNotify &&
          needsPermissionUnlock &&
          !mediaStreamRef.current &&
          navigator.mediaDevices?.getUserMedia
        ) {
          try {
            const tempStream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
            tempStream.getTracks().forEach((t) => t.stop());
            allDevices = await navigator.mediaDevices.enumerateDevices();
            rawVideoInputs = allDevices.filter((d) => d.kind === 'videoinput');
            selectableDevices = rawVideoInputs.filter((d) => Boolean(d.deviceId));
          } catch (err) {
            if (withNotify) {
              setCameraError(formatCameraError(err));
              showToast(formatCameraError(err));
              return;
            }
          }
        }

        const mapped = selectableDevices.map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Kamera ${idx + 1}`,
        }));
        setCameraDevices(mapped);

        if (withNotify) {
          if (mapped.length > 0) {
            showToast(`${mapped.length} perangkat kamera terdeteksi.`);
          } else if (rawVideoInputs.length > 0) {
            showToast(
              'Kamera terdeteksi tapi izin browser belum diberikan. Klik Coba lagi.'
            );
          } else {
            showToast(
              'Tidak ada kamera terdeteksi (cek USB / Iriun PC / Capture Card).'
            );
          }
        }
      } catch {
        if (withNotify) {
          showToast('Gagal memindai perangkat kamera.');
        }
      } finally {
        if (withNotify) {
          setIsScanningDevices(false);
        }
      }
    },
    [formatCameraError, showToast]
  );

  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.addEventListener
    ) {
      return;
    }

    const handleDeviceChange = () => {
      void refreshCameraDevices(false);
    };

    navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
    return () => {
      navigator.mediaDevices.removeEventListener(
        'devicechange',
        handleDeviceChange
      );
    };
  }, [refreshCameraDevices]);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError(null);
    if (!config.showLive) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Akses kamera diblokir browser (wajib buka lewat https:// atau http://localhost).'
      );
      return;
    }

    try {
      const { stream, usedFallback } = await acquireCameraStream(selectedCameraId);
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {
          // Abaikan interruption autoplay karena video sudah muted + playsInline
        }
        setIsCameraReady(true);
      }
      const trackDeviceId = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
      if (trackDeviceId) {
        setActiveDeviceId(trackDeviceId);
      }
      if (usedFallback) {
        showToast('Kamera pilihan gagal diakses, menampilkan kamera default.');
      }
      void refreshCameraDevices(false);
    } catch (err) {
      setCameraError(formatCameraError(err));
      setIsCameraReady(false);
      void refreshCameraDevices(false);
    }
  }, [
    acquireCameraStream,
    config.showLive,
    formatCameraError,
    refreshCameraDevices,
    selectedCameraId,
    showToast,
    stopCamera,
  ]);

  useEffect(() => {
    let cancelled = false;

    async function initCamera() {
      if (!config.showLive) {
        return;
      }
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        await Promise.resolve();
        if (!cancelled) {
          setCameraError(
            'Akses kamera diblokir browser (wajib buka lewat https:// atau http://localhost).'
          );
        }
        return;
      }

      stopCamera();

      try {
        const { stream, usedFallback } = await acquireCameraStream(selectedCameraId);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try {
            await videoRef.current.play();
          } catch {
            // Abaikan interruption autoplay karena video sudah muted + playsInline
          }
          if (!cancelled) {
            setCameraError(null);
            setIsCameraReady(true);
          }
        }
        if (!cancelled) {
          const trackDeviceId = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
          if (trackDeviceId) {
            setActiveDeviceId(trackDeviceId);
          }
          if (usedFallback) {
            showToast('Kamera pilihan gagal diakses, menampilkan kamera default.');
          }
          void refreshCameraDevices(false);
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(formatCameraError(err));
          setIsCameraReady(false);
          void refreshCameraDevices(false);
        }
      }
    }

    void initCamera();
    return () => {
      cancelled = true;
      clearActionTimers();
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      stopCamera();
    };
  }, [
    acquireCameraStream,
    clearActionTimers,
    config.showLive,
    formatCameraError,
    refreshCameraDevices,
    selectedCameraId,
    showToast,
    stopCamera,
  ]);

  const getSlotTargetAspect = useCallback(
    (slotNum: number): number => {
      if (!hasTemplateSlots) {
        return fallbackAspectRatio;
      }
      const meta = effectiveSlots[slotNum - 1];
      if (!meta) return fallbackAspectRatio;
      return getSlotAspectRatio(meta, outputWidth, outputHeight);
    },
    [effectiveSlots, fallbackAspectRatio, hasTemplateSlots, outputHeight, outputWidth]
  );

  const captureSingleFrame = useCallback(
    (slotNum: number): string => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!canvas) return '';

      if (config.flashWhite || config.whiteScreenFlash) {
        setIsFlashing(true);
        setTimeout(() => setIsFlashing(false), 360);
      }

      const targetAspect = getSlotTargetAspect(slotNum);
      const hasLiveVideo = Boolean(
        video && config.showLive && isCameraReady && video.readyState >= 2
      );

      let outMaxEdge = 1200;
      let sx = 0;
      let sy = 0;
      let sw = 0;
      let sh = 0;

      if (hasLiveVideo && video) {
        const vidW = Math.max(1, video.videoWidth || 1920);
        const vidH = Math.max(1, video.videoHeight || 1080);
        const vidAspect = vidW / vidH;

        sw = vidW;
        sh = vidH;
        if (vidAspect > targetAspect) {
          sw = vidH * targetAspect;
          sx = (vidW - sw) / 2;
        } else {
          sh = vidW / targetAspect;
          sy = (vidH - sh) / 2;
        }
        outMaxEdge = Math.min(1920, Math.max(1200, Math.round(Math.max(sw, sh))));
      }

      const outW =
        targetAspect >= 1
          ? outMaxEdge
          : Math.max(480, Math.round(outMaxEdge * targetAspect));
      const outH =
        targetAspect >= 1
          ? Math.max(480, Math.round(outMaxEdge / targetAspect))
          : outMaxEdge;

      canvas.width = outW;
      canvas.height = outH;

      const ctx = canvas.getContext('2d');
      if (!ctx) return '';

      if (hasLiveVideo && video) {
        ctx.save();
        ctx.filter = buildCameraFilterCss(config.cameraFilters);
        if (config.mirrorLive) {
          ctx.translate(outW, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
        ctx.restore();
      } else {
        ctx.fillStyle = '#121212';
        ctx.fillRect(0, 0, outW, outH);
        ctx.fillStyle = '#e5e7eb';
        ctx.font = 'bold 32px Arial, Helvetica, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`SLOT ${slotNum} CAPTURE`, outW / 2, outH / 2);
      }

      return canvas.toDataURL('image/png');
    },
    [
      config.cameraFilters,
      config.flashWhite,
      config.mirrorLive,
      config.showLive,
      config.whiteScreenFlash,
      getSlotTargetAspect,
      isCameraReady,
    ]
  );

  const getSlotDuration = useCallback(
    (slot: number, modeOverride?: CaptureMode, customOverride?: number | null) => {
      const ov = customOverride !== undefined ? customOverride : durationOverride;
      if (ov !== null && ov > 0) return ov;
      return getConfigSlotDuration(config, modeOverride ?? selectedMode, slot);
    },
    [config, durationOverride, selectedMode]
  );

  const selectSlot = useCallback(
    (
      slotNumber: number,
      options?: { autoStart?: boolean; mode?: CaptureMode; customDuration?: number | null }
    ) => {
      clearActionTimers();
      const dur = getSlotDuration(
        slotNumber,
        options?.mode,
        options?.customDuration
      );
      const shouldStart = options?.autoStart ?? true;

      totalDurationRef.current = dur;
      remainingRef.current = dur;
      lastTickSecondRef.current = dur;
      lastTimestampRef.current = null;

      setActiveSlot(slotNumber);
      setTotalDuration(dur);
      setRemainingTime(dur);
      setIsCancelled(false);
      setIsRunning(shouldStart);
      setStatusLabel(shouldStart ? '' : 'TAP TO START');
    },
    [clearActionTimers, getSlotDuration]
  );

  const finishWithShots = useCallback(
    (photosMap: Record<number, string>) => {
      const ordered = Array.from({ length: totalSlots }, (_, idx) => idx + 1)
        .map((n) => photosMap[n])
        .filter((u): u is string => Boolean(u));
      if (ordered.length > 0) {
        onComplete(ordered, ordered[0]);
      }
    },
    [onComplete, totalSlots]
  );

  const handleSlotComplete = useCallback(
    (completedSlot: number) => {
      setIsRunning(false);
      playBeep(880, 0.25, 'triangle');

      const shotUrl = captureSingleFrame(completedSlot);
      if (shotUrl) {
        const nextPhotos = { ...slotPhotosRef.current, [completedSlot]: shotUrl };
        slotPhotosRef.current = nextPhotos;
        setSlotPhotos(nextPhotos);
      }

      showToast(`Slot ${completedSlot} dari ${totalSlots} Selesai!`);

      if (autoNext && completedSlot < totalSlots) {
        setStatusLabel('NEXT...');
        nextSlotTimerRef.current = setTimeout(() => {
          selectSlot(completedSlot + 1, { autoStart: true });
        }, 900);
      } else {
        setStatusLabel('DONE');
        if (autoNext && completedSlot >= totalSlots) {
          const previewMs = Math.max(
            1200,
            (config.photoSettings.preview || 2) * 1000
          );
          autoCompleteTimerRef.current = setTimeout(() => {
            finishWithShots(slotPhotosRef.current);
          }, previewMs);
        }
      }
    },
    [
      autoNext,
      captureSingleFrame,
      config.photoSettings.preview,
      finishWithShots,
      playBeep,
      selectSlot,
      showToast,
      totalSlots,
    ]
  );

  // 60fps smooth countdown animation loop
  useEffect(() => {
    if (!isRunning || isCancelled || isMissingTemplateSlots) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastTimestampRef.current = null;
      return;
    }

    const tick = (timestamp: number) => {
      if (lastTimestampRef.current === null) {
        lastTimestampRef.current = timestamp;
      }
      const deltaSeconds = (timestamp - lastTimestampRef.current) / 1000;
      lastTimestampRef.current = timestamp;

      const nextRemaining = Math.max(0, remainingRef.current - deltaSeconds);
      remainingRef.current = nextRemaining;
      setRemainingTime(nextRemaining);

      const displaySec = Math.ceil(nextRemaining);
      if (displaySec < lastTickSecondRef.current && displaySec > 0) {
        playBeep(520, 0.07);
        lastTickSecondRef.current = displaySec;
      }

      if (nextRemaining <= 0) {
        rafRef.current = null;
        handleSlotComplete(activeSlot);
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isRunning, isCancelled, isMissingTemplateSlots, activeSlot, handleSlotComplete, playBeep]);

  const handleTimerCircleClick = useCallback(() => {
    if (autoCompleteTimerRef.current) {
      clearTimeout(autoCompleteTimerRef.current);
      autoCompleteTimerRef.current = null;
    }
    if (isCancelled || remainingRef.current <= 0) {
      selectSlot(activeSlot, { autoStart: true });
      return;
    }
    const next = !isRunning;
    setIsRunning(next);
    if (next) {
      lastTimestampRef.current = null;
      setStatusLabel('');
      showToast('Hitung mundur dilanjutkan');
    } else {
      setStatusLabel('PAUSED');
      showToast('Hitung mundur dijeda');
    }
  }, [activeSlot, isCancelled, isRunning, selectSlot, showToast]);

  const handleCancelOrRestart = () => {
    if (!isCancelled && remainingTime > 0 && (isRunning || statusLabel === 'PAUSED')) {
      clearActionTimers();
      setIsCancelled(true);
      setIsRunning(false);
      setStatusLabel('CANCELLED');
      showToast('Hitung mundur dibatalkan');
    } else {
      selectSlot(activeSlot, { autoStart: true });
      showToast(`Memulai ulang Slot ${activeSlot}`);
    }
  };

  const handleOpenSettings = () => {
    wasRunningBeforeSettingsRef.current = isRunning;
    setIsRunning(false);
    setTempDuration(durationOverride ?? totalDuration);
    setTempSound(soundEnabled);
    setTempAutoNext(autoNext);
    setIsSettingsOpen(true);
  };

  const handleCloseSettings = () => {
    setIsSettingsOpen(false);
    if (
      wasRunningBeforeSettingsRef.current &&
      !isCancelled &&
      remainingRef.current > 0
    ) {
      lastTimestampRef.current = null;
      setIsRunning(true);
    }
  };

  const handleApplySettings = () => {
    setDurationOverride(tempDuration);
    setSoundEnabled(tempSound);
    setAutoNext(tempAutoNext);
    setIsSettingsOpen(false);
    selectSlot(activeSlot, {
      autoStart: true,
      customDuration: tempDuration,
    });
    showToast(`Pengaturan diterapkan (${tempDuration} detik)`);
  };

  const handleResetAllSlots = () => {
    slotPhotosRef.current = {};
    setSlotPhotos({});
    setIsSettingsOpen(false);
    selectSlot(1, { autoStart: true });
    showToast('Semua slot telah di-reset ke awal');
  };

  const handleUploadFallback = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const url = typeof ev.target?.result === 'string' ? ev.target.result : '';
      if (url) {
        clearActionTimers();
        setIsRunning(false);
        setIsSettingsOpen(false);
        const nextPhotos = { ...slotPhotosRef.current, [activeSlot]: url };
        slotPhotosRef.current = nextPhotos;
        setSlotPhotos(nextPhotos);
        setStatusLabel('DONE');
        showToast(`Foto diunggah ke Slot ${activeSlot}`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFullscreenClick = async () => {
    if (onToggleFullscreen) {
      onToggleFullscreen();
      return;
    }
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      showToast('Mode layar penuh tidak didukung di frame ini');
    }
  };

  // Keyboard shortcuts (Space = Pause/Resume, 1..N = Select Slot)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isSettingsOpen) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTimerCircleClick();
      } else if (/^[1-9]$/.test(e.key)) {
        const num = Number(e.key);
        if (num >= 1 && num <= totalSlots) {
          selectSlot(num, { autoStart: true });
          showToast(`Beralih ke Slot ${num}`);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleTimerCircleClick, isSettingsOpen, selectSlot, showToast, totalSlots]);

  const progress = totalDuration > 0 ? Math.max(0, remainingTime / totalDuration) : 0;
  const strokeDashoffset = -(RING_CIRCUMFERENCE * (1 - progress));
  const displaySecond = Math.ceil(remainingTime);
  const ringStrokeColor = isCancelled
    ? '#ef4444'
    : config.countdownColor || '#ffffff';

  const slotNumbers = Array.from({ length: totalSlots }, (_, idx) => idx + 1);
  const capturedList = slotNumbers
    .map((n) => slotPhotos[n])
    .filter((u): u is string => Boolean(u));
  const allSlotsDone = capturedList.length === totalSlots;
  const activeSlotAspect = getSlotTargetAspect(activeSlot);
  const activeSlotAspectLabel = formatSlotAspectLabel(activeSlotAspect);

  const rotationClass =
    config.rotation === '90'
      ? 'rotate-90'
      : config.rotation === '180'
        ? 'rotate-180'
        : config.rotation === '270'
          ? '-rotate-90'
          : '';

  const isCancelStateRestart =
    isCancelled || remainingTime <= 0 || (!isRunning && statusLabel === 'DONE');

  const cameraFilterCss = useMemo(
    () => buildCameraFilterCss(config.cameraFilters),
    [config.cameraFilters]
  );

  // Compact shoot strip at the bottom/top/right so it does not obstruct the live camera viewfinder
  const isRightThumbPos = config.thumbPos === 'right';
  const slotCardsSection =
    config.thumbnails && totalSlots > 0 ? (
    <div
      className={
        isRightThumbPos
          ? 'fixed right-4 sm:right-6 top-1/2 -translate-y-1/2 z-20'
          : 'w-full flex justify-center z-20 px-2'
      }
    >
      <div
        className={`inline-flex items-center justify-center gap-2 px-2.5 py-1.5 rounded-xl bg-black/70 backdrop-blur-md border border-white/15 shadow-2xl ${
          isRightThumbPos ? 'flex-col max-h-[70vh] overflow-y-auto' : 'max-w-full overflow-x-auto'
        }`}
      >
        {slotNumbers.map((slotNum) => {
          const isActive = activeSlot === slotNum && !isCancelled;
          const capturedUrl = slotPhotos[slotNum];
          const isCompleted = Boolean(capturedUrl);
          const slotAspect = getSlotTargetAspect(slotNum);
          const thumbHeight = 46;
          const thumbWidth = Math.max(36, Math.min(84, Math.round(thumbHeight * slotAspect)));

          return (
            <button
              key={slotNum}
              type="button"
              onClick={() => {
                selectSlot(slotNum, { autoStart: true });
                showToast(`Beralih ke Slot ${slotNum}`);
              }}
              style={{
                width: `${thumbWidth}px`,
                height: `${thumbHeight}px`,
              }}
              title={`Slot ${slotNum} (${formatSlotAspectLabel(slotAspect)})`}
              className={`shrink-0 rounded-md flex flex-col items-center justify-center relative cursor-pointer group overflow-hidden border transition-all duration-200 ${
                isActive
                  ? 'border-white ring-2 ring-purple-400/80 bg-[#52525b] scale-105 shadow-[0_0_16px_rgba(168,85,247,0.45)]'
                  : isCompleted
                    ? 'border-emerald-400 bg-[#2e3b32]'
                    : 'border-white/20 bg-neutral-800/90 hover:bg-neutral-700'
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

              <span
                className={`text-xs sm:text-sm font-bold z-10 transition-transform group-hover:scale-110 ${
                  capturedUrl
                    ? 'text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]'
                    : 'text-white'
                }`}
              >
                {slotNum}
              </span>

              {isCompleted && (
                <span className="absolute top-0.5 right-0.5 z-10 w-3.5 h-3.5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <div className="fixed inset-0 z-50 bg-[#121212] text-white flex flex-col justify-between p-5 sm:p-8 select-none overflow-hidden">
      {/* Live Camera Background Layer (jika showLive aktif) */}
      {config.showLive && (
        <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden flex items-center justify-center">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ filter: cameraFilterCss }}
            className={`w-full h-full ${config.cropLive ? 'object-cover' : 'object-contain'} ${
              config.mirrorLive ? '-scale-x-100' : ''
            } ${rotationClass} ${isCameraReady && !cameraError ? 'opacity-100' : 'opacity-0'} transition-opacity duration-300`}
          />
        </div>
      )}

      {/* Dynamic Viewfinder Spotlight Mask (tanpa border, tinggi penuh layar, sisi luar gelap transparan) */}
      {!isMissingTemplateSlots && (
        <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden flex items-center justify-center">
          <div
            style={{
              aspectRatio: `${activeSlotAspect}`,
              height: `min(100dvh, calc(100vw / ${activeSlotAspect}))`,
              maxHeight: '100dvh',
              maxWidth: '100vw',
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.72)',
            }}
            className="transition-all duration-300"
          />
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />

      {/* Flash Screen White */}
      <div
        className={`absolute inset-0 bg-white z-50 pointer-events-none transition-opacity duration-300 ${
          isFlashing ? 'opacity-95' : 'opacity-0'
        }`}
      />

      {/* ================= BARIS ATAS (TOP BAR) ================= */}
      <header className="w-full flex items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={() => {
                clearActionTimers();
                onBack();
              }}
              title="Kembali ke layar sebelumnya"
              className="bg-[#080808] hover:bg-[#1c1c1c] border border-[#262626] hover:border-[#404040] flex items-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold tracking-wider uppercase text-neutral-300 hover:text-white shadow-lg cursor-pointer transition active:scale-95"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">BACK</span>
            </button>
          )}

          {config.cancelBtn && (
            <button
              type="button"
              onClick={handleCancelOrRestart}
              title="Batalkan atau Reset Hitung Mundur"
              className="bg-[#080808] hover:bg-[#1c1c1c] border border-[#262626] hover:border-[#404040] flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold tracking-wider uppercase text-white shadow-lg cursor-pointer transition active:scale-95"
            >
              {isCancelStateRestart ? (
                <RotateCcw className="w-4 h-4 text-neutral-300" />
              ) : (
                <X className="w-4 h-4 text-neutral-300" />
              )}
              <span>{isCancelStateRestart ? 'RESTART' : 'CANCEL'}</span>
            </button>
          )}
        </div>

        {/* Mode Badge / Info */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#080808]/90 border border-[#262626] text-[11px] font-medium tracking-wider uppercase text-neutral-300">
          <span>{selectedMode.toUpperCase()}</span>
          <span className="text-neutral-600">•</span>
          <span>
            {templateName ? `${templateName} • ` : ''}
            {isMissingTemplateSlots
              ? '0 SLOT (TIDAK VALID)'
              : `SHOOT ${activeSlot}/${totalSlots} (${activeSlotAspectLabel})`}
          </span>
        </div>

        {/* Grup Tombol Kanan Atas: PILIH KAMERA, FULL SCREEN & SETTINGS */}
        <div className="flex items-center gap-2.5 flex-wrap justify-end">
          <div className="flex items-center bg-[#080808] border border-[#262626] hover:border-[#404040] rounded-lg shadow-lg overflow-hidden transition">
            <div className="flex items-center pl-2.5 shrink-0">
              <Camera
                className={`w-3.5 h-3.5 ${
                  isCameraReady
                    ? 'text-emerald-400'
                    : cameraError
                      ? 'text-rose-400'
                      : 'text-neutral-300'
                }`}
              />
            </div>
            <select
              aria-label="Pilih perangkat kamera"
              title="Pilih perangkat kamera (Webcam, Iriun HP USB, Capture Card / DSLR)"
              value={
                cameraDevices.some((d) => d.deviceId === selectedCameraId)
                  ? selectedCameraId
                  : cameraDevices.some((d) => d.deviceId === activeDeviceId)
                    ? activeDeviceId
                    : cameraDevices[0]?.deviceId ?? 'default'
              }
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedCameraId(nextId);
                const optLabel =
                  e.target.options[e.target.selectedIndex]?.text || 'Kamera';
                showToast(`Beralih ke: ${optLabel}`);
              }}
              disabled={!config.showLive}
              className="bg-[#080808] hover:bg-[#1c1c1c] text-[11px] sm:text-xs font-semibold tracking-wide text-white pl-2 pr-2 py-2.5 max-w-[140px] sm:max-w-[190px] md:max-w-[230px] truncate focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {cameraDevices.length > 0 ? (
                cameraDevices.map((dev) => (
                  <option
                    key={dev.deviceId}
                    value={dev.deviceId}
                    className="bg-[#121212] text-white"
                  >
                    {dev.label}
                  </option>
                ))
              ) : (
                <option value="default" className="bg-[#121212] text-white">
                  Default Camera
                </option>
              )}
            </select>
            <button
              type="button"
              onClick={() => void refreshCameraDevices(true)}
              disabled={isScanningDevices || !config.showLive}
              title="Scan ulang perangkat kamera"
              aria-label="Scan ulang perangkat kamera"
              className="px-2.5 py-2.5 border-l border-[#262626] bg-[#080808] hover:bg-[#1c1c1c] text-neutral-300 hover:text-white transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isScanningDevices ? 'animate-spin' : ''}`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleFullscreenClick()}
            title="Layar Penuh"
            className="bg-[#080808] hover:bg-[#1c1c1c] border border-[#262626] hover:border-[#404040] flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-white shadow-lg cursor-pointer transition active:scale-95"
          >
            {isFullscreen ? (
              <>
                <Minimize className="w-3.5 h-3.5 text-neutral-300" />
                <span className="hidden sm:inline">EXIT FULL SCREEN</span>
              </>
            ) : (
              <>
                <Maximize className="w-3.5 h-3.5 text-neutral-300" />
                <span className="hidden sm:inline">FULL SCREEN</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenSettings}
            title="Pengaturan Preview"
            className="bg-[#080808] hover:bg-[#1c1c1c] border border-[#262626] hover:border-[#404040] flex items-center justify-center p-2.5 rounded-lg text-white shadow-lg cursor-pointer transition active:scale-95"
          >
            <Settings
              className={`w-4 h-4 text-neutral-300 transition-transform duration-300 ${
                isSettingsOpen ? 'rotate-90' : ''
              }`}
            />
          </button>
        </div>
      </header>

      {/* Top Thumbnails (jika config.thumbPos === 'top') */}
      {config.thumbPos === 'top' && <div className="pt-4">{slotCardsSection}</div>}
      {config.thumbPos === 'right' && slotCardsSection}

      {/* ================= AREA TENGAH (COUNTDOWN CIRCLE / VALIDASI 0 SLOT) ================= */}
      <main className="flex-1 flex flex-col items-center justify-center my-4 relative z-20 gap-5">
        {config.headerText?.trim() && !isMissingTemplateSlots && (
          <div className="text-lg sm:text-2xl font-bold tracking-widest text-white uppercase drop-shadow-[0_2px_10px_rgba(168,85,247,0.8)] text-center">
            {config.headerText}
          </div>
        )}
        {isMissingTemplateSlots ? (
          <div className="max-w-md w-full bg-[#140e21]/95 border border-rose-500/50 rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 flex items-center justify-center mx-auto">
              <TriangleAlert className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base sm:text-lg font-bold tracking-wider uppercase text-white">
                0 Slot Foto Terdeteksi
              </h3>
              <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
                {slotScanError ||
                  'Pastikan Template memiliki area transparan agar slot shoot dan penempatan foto ke frame dapat berjalan.'}
              </p>
            </div>
            {onBack && (
              <button
                type="button"
                onClick={() => {
                  clearActionTimers();
                  onBack();
                }}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-white hover:bg-neutral-200 text-black text-xs font-bold tracking-wider uppercase cursor-pointer transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Pilih Template Lain</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {cameraError && config.showLive && (
              <div className="max-w-lg flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-950/90 border border-amber-500/40 text-amber-200 text-xs text-left">
                <TriangleAlert className="w-4 h-4 shrink-0 text-amber-300" />
                <span>{cameraError}</span>
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="underline font-semibold ml-1 shrink-0 cursor-pointer hover:text-white"
                >
                  Coba lagi
                </button>
              </div>
            )}

            {/* Container Lingkaran Timer */}
            <div
              onClick={handleTimerCircleClick}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleTimerCircleClick();
                }
              }}
              title="Klik untuk Jeda / Lanjutkan"
              className="relative flex items-center justify-center w-52 h-52 sm:w-64 sm:h-64 cursor-pointer group"
            >
              <svg className="w-full h-full" viewBox="0 0 220 220">
                <circle
                  cx="110"
                  cy="110"
                  r={RING_RADIUS}
                  fill="transparent"
                  stroke="#1c1c1c"
                  strokeWidth="3.5"
                />
                <circle
                  cx="110"
                  cy="110"
                  r={RING_RADIUS}
                  fill="transparent"
                  stroke={ringStrokeColor}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
                  strokeDashoffset={strokeDashoffset}
                  style={{
                    transform: 'rotate(-90deg)',
                    transformOrigin: '50% 50%',
                    transition: 'stroke-dashoffset 0.08s linear',
                  }}
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  style={{ color: config.countdownColor || '#ffffff' }}
                  className="text-6xl sm:text-7xl font-normal tracking-tight transition-transform duration-200 group-hover:scale-105"
                >
                  {displaySecond}
                </span>
                {statusLabel && (
                  <span className="text-[11px] uppercase tracking-widest text-neutral-300 mt-1">
                    {statusLabel}
                  </span>
                )}
              </div>
            </div>

            {/* Tombol Lanjut / Ulangi jika ada foto yang sudah diambil */}
            {capturedList.length > 0 && (!isRunning || allSlotsDone) && (
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleResetAllSlots}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#080808] hover:bg-[#1c1c1c] border border-[#262626] text-xs font-semibold tracking-wider uppercase text-neutral-200 cursor-pointer transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>ULANGI</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearActionTimers();
                    finishWithShots(slotPhotos);
                  }}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-white hover:bg-neutral-200 text-black text-xs font-bold tracking-wider uppercase cursor-pointer transition shadow-lg"
                >
                  <Check className="w-4 h-4" />
                  <span>LANJUT KE HASIL ({capturedList.length}/{totalSlots})</span>
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* ================= AREA BAWAH (START BUTTON & KOTAK SHOOT MINI) ================= */}
      <footer className="pb-1 sm:pb-2 z-20 flex flex-col items-center gap-3">
        {shouldWaitForStartButton &&
          !isRunning &&
          !isCancelled &&
          capturedList.length === 0 &&
          !isMissingTemplateSlots && (
            <button
              type="button"
              onClick={handleTimerCircleClick}
              className="px-10 py-3 rounded-xl bg-[#a818ff] hover:bg-[#b538ff] active:scale-95 text-[#fef08a] font-normal text-xl tracking-[0.14em] uppercase shadow-[0_0_24px_rgba(168,24,255,0.65)] transition-all cursor-pointer"
            >
              START
            </button>
          )}
        {config.thumbPos === 'bottom' && slotCardsSection}
      </footer>

      {/* ================= MODAL PENGATURAN (SETTINGS) ================= */}
      {isSettingsOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseSettings();
          }}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4"
        >
          <div className="bg-[#181818] border border-neutral-800 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-4 mb-5">
              <div className="flex items-center gap-2.5">
                <Sliders className="w-5 h-5 text-white" />
                <h2 className="text-base font-semibold tracking-wide text-white">
                  Pengaturan Preview Screen
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCloseSettings}
                className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-5">
              {/* Durasi Hitung Mundur */}
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-neutral-400 mb-2">
                  Durasi Hitung Mundur (Detik)
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {DURATION_PRESETS.map((sec) => {
                    const active = tempDuration === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setTempDuration(sec)}
                        className={`py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'border-white bg-white text-black'
                            : 'border-neutral-700 bg-neutral-900 text-white hover:border-white'
                        }`}
                      >
                        {sec}s
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mode Switcher (jika lebih dari 1 mode aktif) */}
              {enabledModes.length > 1 && (
                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-neutral-400 mb-2">
                    Mode Capture
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {enabledModes.map((m) => {
                      const Icon = m.icon;
                      const active = selectedMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSelectedMode(m.id);
                            setDurationOverride(null);
                            const nextDur = getConfigSlotDuration(
                              config,
                              m.id,
                              activeSlot
                            );
                            setTempDuration(nextDur);
                          }}
                          className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                            active
                              ? 'border-white bg-white text-black'
                              : 'border-neutral-700 bg-neutral-900 text-neutral-200 hover:border-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Efek Suara Beep */}
              <div className="flex items-center justify-between pt-1">
                <div>
                  <p className="text-sm font-medium text-white">
                    Suara Hitung Mundur (Beep)
                  </p>
                  <p className="text-xs text-neutral-400">
                    Bunyi nada setiap detik berjalan
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={tempSound}
                  onClick={() => setTempSound((v) => !v)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                    tempSound ? 'bg-emerald-500' : 'bg-neutral-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      tempSound ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Auto-Next Slot */}
              <div className="flex items-center justify-between pt-1">
                <div>
                  <p className="text-sm font-medium text-white">
                    Otomatis Lanjut ke Slot Berikutnya
                  </p>
                  <p className="text-xs text-neutral-400">
                    {totalSlots > 1
                      ? `Berpindah otomatis dari 1 → ${totalSlots}`
                      : '1 kotak shoot (langsung selesai)'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={tempAutoNext}
                  onClick={() => setTempAutoNext((v) => !v)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                    tempAutoNext ? 'bg-emerald-500' : 'bg-neutral-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      tempAutoNext ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Upload Foto Fallback */}
              <div className="pt-1">
                <label className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold uppercase tracking-wider text-neutral-200 cursor-pointer transition">
                  <Upload className="w-4 h-4" />
                  <span>Upload Foto Manual ke Slot {activeSlot}</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleUploadFallback}
                  />
                </label>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-neutral-800 flex justify-between items-center">
              <button
                type="button"
                onClick={handleResetAllSlots}
                className="text-xs text-red-400 hover:text-red-300 font-medium px-3 py-2 rounded-lg hover:bg-red-950/40 transition-colors cursor-pointer"
              >
                Reset Semua Sesi
              </button>
              <button
                type="button"
                onClick={handleApplySettings}
                className="bg-white text-black hover:bg-neutral-200 text-xs font-semibold uppercase tracking-wider px-5 py-2.5 rounded-lg transition-colors cursor-pointer"
              >
                Terapkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= TOAST NOTIFICATION ================= */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-neutral-900 border border-neutral-700 text-white text-xs font-medium px-4 py-2.5 rounded-full shadow-xl z-50 flex items-center gap-2 pointer-events-none">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
