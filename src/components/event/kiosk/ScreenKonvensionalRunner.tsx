'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Images,
  Infinity as InfinityIcon,
  RotateCcw,
  TriangleAlert,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type {
  CaptureMode,
  ScreenKonvensionalConfig,
} from '@/lib/event-settings-types';

interface ScreenKonvensionalRunnerProps {
  config: ScreenKonvensionalConfig;
  onComplete: (shots: string[], primaryPhoto: string) => void;
}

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

function getViewportAspectStyle(config: ScreenKonvensionalConfig): React.CSSProperties {
  const [w, h] = config.aspectRatio.split(':').map(Number);
  if (!w || !h) return { aspectRatio: '9 / 16' };
  const isLandscape = config.orientation === 'landscape';
  const ratioW = isLandscape ? Math.max(w, h) : Math.min(w, h);
  const ratioH = isLandscape ? Math.min(w, h) : Math.max(w, h);
  if (config.aspectRatio === '1:1') return { aspectRatio: '1 / 1' };
  return { aspectRatio: `${ratioW} / ${ratioH}` };
}

export default function ScreenKonvensionalRunner({
  config,
  onComplete,
}: ScreenKonvensionalRunnerProps) {
  const enabledModes = MODE_LABELS.filter((m) => config.modesEnabled[m.id]);
  const initialMode = config.modesEnabled[config.activeMode]
    ? config.activeMode
    : enabledModes[0]?.id ?? 'photo';

  const [selectedMode, setSelectedMode] = useState<CaptureMode>(initialMode);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isCapturingSequence, setIsCapturingSequence] = useState(false);
  const [isFlashing, setIsFlashing] = useState(false);
  const [capturedShots, setCapturedShots] = useState<string[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const clearTimers = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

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

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser tidak mendukung akses kamera.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsCameraReady(true);
      }
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Gagal mengakses kamera.'
      );
      setIsCameraReady(false);
    }
  }, [stopCamera]);

  useEffect(() => {
    let cancelled = false;

    async function initCamera() {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        await Promise.resolve();
        if (!cancelled) {
          setCameraError('Browser tidak mendukung akses kamera.');
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          if (!cancelled) {
            setCameraError(null);
            setIsCameraReady(true);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setCameraError(
            err instanceof Error ? err.message : 'Gagal mengakses kamera.'
          );
          setIsCameraReady(false);
        }
      }
    }

    void initCamera();
    return () => {
      cancelled = true;
      clearTimers();
      stopCamera();
    };
  }, [clearTimers, stopCamera]);

  const captureSingleFrame = useCallback((): string => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!canvas) return '';

    if (config.flashWhite) {
      setIsFlashing(true);
      setTimeout(() => setIsFlashing(false), 360);
    }

    const width = video?.videoWidth || 720;
    const height = video?.videoHeight || 1080;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    if (video && isCameraReady && video.readyState >= 2) {
      ctx.save();
      if (config.mirrorLive) {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, width, height);
      ctx.restore();
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#a855f7';
      ctx.font = 'bold 28px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CEKREKS CAPTURE', width / 2, height / 2);
    }

    return canvas.toDataURL('image/png');
  }, [config.flashWhite, config.mirrorLive, isCameraReady]);

  const cancelCaptureSequence = useCallback(() => {
    clearTimers();
    setIsCapturingSequence(false);
    setCountdown(null);
  }, [clearTimers]);

  const startCaptureSequence = useCallback(() => {
    if (isCapturingSequence) return;
    clearTimers();
    setIsCapturingSequence(true);
    setCapturedShots([]);

    const totalShots =
      selectedMode === 'gif'
        ? Math.min(4, Math.max(2, config.gifSettings.photosToCapture))
        : 1;

    const firstDelay =
      selectedMode === 'photo'
        ? config.photoSettings.before1
        : selectedMode === 'gif'
          ? config.gifSettings.before1
          : selectedMode === 'boomerang'
            ? config.boomSettings.countdown
            : config.videoSettings.countdown1;

    const nextDelay =
      selectedMode === 'photo'
        ? config.photoSettings.beforeOther
        : selectedMode === 'gif'
          ? config.gifSettings.beforeOther
          : firstDelay;

    const collected: string[] = [];
    let currentShot = 1;

    const runCountdown = (seconds: number) => {
      let current = Math.max(1, seconds);
      setCountdown(current);

      intervalRef.current = setInterval(() => {
        current -= 1;
        if (current > 0) {
          setCountdown(current);
        } else {
          if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
          setCountdown(null);
          const shotUrl = captureSingleFrame();
          if (shotUrl) {
            collected.push(shotUrl);
            setCapturedShots([...collected]);
          }

          if (currentShot < totalShots) {
            currentShot += 1;
            timeoutRef.current = setTimeout(() => runCountdown(nextDelay), 650);
          } else {
            setIsCapturingSequence(false);
          }
        }
      }, 1000);
    };

    runCountdown(firstDelay);
  }, [
    isCapturingSequence,
    clearTimers,
    selectedMode,
    config,
    captureSingleFrame,
  ]);

  const handleUploadFallback = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const url = typeof ev.target?.result === 'string' ? ev.target.result : '';
      if (url) {
        setCapturedShots([url]);
      }
    };
    reader.readAsDataURL(file);
  };

  const rotationClass =
    config.rotation === '90'
      ? 'rotate-90'
      : config.rotation === '180'
        ? 'rotate-180'
        : config.rotation === '270'
          ? '-rotate-90'
          : '';

  const thumbnailStrip =
    config.thumbnails && capturedShots.length > 0 ? (
      <div className="flex items-center justify-center gap-2 px-3 py-2 bg-black/75 backdrop-blur-md rounded-xl border border-white/15">
        {capturedShots.map((shot, idx) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={idx}
            src={shot}
            alt={`Shot ${idx + 1}`}
            className="w-12 h-14 object-cover rounded-lg border border-purple-400/60"
          />
        ))}
      </div>
    ) : null;

  return (
    <section className="w-full max-w-4xl flex flex-col items-center justify-center text-center space-y-4">
      <div className="space-y-1">
        <h2 className="text-xl md:text-2xl font-bold font-tech tracking-wider neon-text-purple uppercase">
          SCREEN KONVENSIONAL
        </h2>
        <p className="text-[11px] font-tech text-purple-300/80 tracking-widest uppercase">
          MODE: {selectedMode.toUpperCase()} • {config.aspectRatio} ({config.orientation.toUpperCase()})
        </p>
      </div>

      {/* Mode Switcher */}
      {enabledModes.length > 1 && !isCapturingSequence && capturedShots.length === 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 bg-black/60 border border-white/10 rounded-full p-1.5">
          {enabledModes.map((mode) => {
            const Icon = mode.icon;
            const active = selectedMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setSelectedMode(mode.id)}
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-tech font-bold tracking-wider transition cursor-pointer ${
                  active
                    ? 'bg-purple-600 text-white shadow-[0_0_15px_rgba(168,85,247,0.5)]'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {config.thumbPos === 'top' && thumbnailStrip}

      {/* Viewport */}
      <div
        style={getViewportAspectStyle(config)}
        className="relative w-full max-w-[380px] sm:max-w-[440px] max-h-[62vh] bg-black rounded-2xl neon-border-purple overflow-hidden flex items-center justify-center"
      >
        {config.showLive && (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full ${config.cropLive ? 'object-cover' : 'object-contain'} ${
              config.mirrorLive ? '-scale-x-100' : ''
            } ${rotationClass} ${isCameraReady && !cameraError ? 'block' : 'hidden'}`}
          />
        )}
        <canvas ref={canvasRef} className="hidden" />

        {(!config.showLive || !isCameraReady || cameraError) && capturedShots.length === 0 && (
          <div className="flex flex-col items-center justify-center p-6 text-center space-y-3 z-10">
            <div className="w-12 h-12 rounded-xl bg-purple-900/30 border border-purple-500/40 flex items-center justify-center text-purple-300">
              {cameraError ? <TriangleAlert className="w-6 h-6 text-amber-400" /> : <Camera className="w-6 h-6" />}
            </div>
            <p className="text-xs text-gray-300 max-w-xs">
              {cameraError
                ? `${cameraError} (Klik Capture untuk Demo Snapshot atau Upload foto)`
                : !config.showLive
                  ? 'Live Preview Kamera Dinonaktifkan'
                  : 'Menyiapkan Kamera...'}
            </p>
            {cameraError && (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-tech uppercase cursor-pointer"
              >
                Retry Camera
              </button>
            )}
          </div>
        )}

        {isFlashing && (
          <div className="absolute inset-0 bg-white z-40 animate-flash pointer-events-none" />
        )}

        {countdown !== null && (
          <div className="absolute inset-0 bg-black/50 z-30 flex flex-col items-center justify-center gap-4">
            <span
              key={countdown}
              style={{ color: config.countdownColor || '#ffffff' }}
              className="font-tech text-8xl font-black drop-shadow-[0_0_25px_rgba(168,85,247,0.8)] animate-pulse"
            >
              {countdown}
            </span>
            {config.cancelBtn && (
              <button
                type="button"
                onClick={cancelCaptureSequence}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-tech uppercase cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Cancel
              </button>
            )}
          </div>
        )}

        {capturedShots.length > 0 && !isCapturingSequence && (
          <div className="absolute inset-0 bg-black/90 z-20 flex flex-col items-center justify-center p-4 gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={capturedShots[0]}
              alt="Captured Preview"
              className="max-h-[75%] w-auto rounded-xl border border-purple-500/50 object-contain"
            />
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCapturedShots([])}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-white/20 text-xs font-tech uppercase cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retake
              </button>
              <button
                type="button"
                onClick={() => onComplete(capturedShots, capturedShots[0])}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg neon-btn-purple text-xs font-tech font-bold uppercase cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> Lanjut
              </button>
            </div>
          </div>
        )}
      </div>

      {config.thumbPos === 'bottom' && thumbnailStrip}

      {capturedShots.length === 0 && !isCapturingSequence && (
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={startCaptureSequence}
            className="flex items-center gap-2 px-6 py-3 rounded-xl neon-btn-purple text-white font-tech text-xs font-bold tracking-wider uppercase cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>MULAI CAPTURE ({selectedMode.toUpperCase()})</span>
          </button>

          <label className="flex items-center gap-2 px-4 py-3 rounded-xl bg-black/70 hover:bg-black border border-white/15 text-xs font-tech tracking-wider uppercase cursor-pointer">
            <Upload className="w-4 h-4 text-purple-400" />
            <span>UPLOAD</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleUploadFallback}
            />
          </label>
        </div>
      )}
    </section>
  );
}
