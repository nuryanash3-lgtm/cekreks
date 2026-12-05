'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type { EventOutputConfig } from '@/lib/event-settings-types';

interface ResultScreenViewProps {
  eventCode: string;
  photoUrl: string;
  capturedShots?: string[];
  conceptTitle?: string;
  outputConfig: EventOutputConfig;
  autoResetSeconds?: number | null;
  onRetake?: () => void;
  onFinishSession: () => void;
}

function loadHtmlImage(src: string, useCors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (useCors) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

async function loadCorsSafeImage(
  eventCode: string,
  url: string
): Promise<HTMLImageElement> {
  if (!url) {
    throw new Error('Empty URL');
  }
  if (url.startsWith('data:') || url.startsWith('/')) {
    return loadHtmlImage(url, false);
  }
  try {
    return await loadHtmlImage(url, true);
  } catch {
    const proxyUrl = `/api/events/${encodeURIComponent(eventCode)}/upload-media?proxyUrl=${encodeURIComponent(url)}`;
    return loadHtmlImage(proxyUrl, false);
  }
}

export default function ResultScreenView({
  eventCode,
  photoUrl,
  capturedShots = [],
  conceptTitle,
  outputConfig,
  autoResetSeconds = null,
  onRetake,
  onFinishSession,
}: ResultScreenViewProps) {
  const shots = capturedShots.length > 0 ? capturedShots : [photoUrl];
  const [selectedShotIdx, setSelectedShotIdx] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(
    autoResetSeconds && autoResetSeconds > 0 ? autoResetSeconds : null
  );

  const activePhotoUrl = shots[selectedShotIdx] || photoUrl;
  const displayedRemaining =
    autoResetSeconds && autoResetSeconds > 0 ? remainingSeconds : null;

  useEffect(() => {
    if (!autoResetSeconds || autoResetSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev === null) return autoResetSeconds;
        if (prev <= 1) {
          clearInterval(timer);
          onFinishSession();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [autoResetSeconds, onFinishSession]);

  const handleDownloadComposite = async () => {
    if (!activePhotoUrl || isDownloading) return;
    setIsDownloading(true);
    try {
      const targetW = outputConfig.outputWidth || 1205;
      const targetH = outputConfig.outputHeight || 1795;

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        throw new Error('Canvas not supported');
      }

      ctx.fillStyle = '#09090d';
      ctx.fillRect(0, 0, targetW, targetH);

      const baseImg = await loadCorsSafeImage(eventCode, activePhotoUrl);
      // Draw photo with object-cover scaling to fill frame transparent openings
      const imgAspect = baseImg.width / Math.max(1, baseImg.height);
      const canvasAspect = targetW / targetH;
      let drawW = targetW;
      let drawH = targetH;
      let offsetX = 0;
      let offsetY = 0;

      if (imgAspect > canvasAspect) {
        drawH = targetH;
        drawW = targetH * imgAspect;
        offsetX = (targetW - drawW) / 2;
      } else {
        drawW = targetW;
        drawH = targetW / imgAspect;
        offsetY = (targetH - drawH) / 2;
      }
      ctx.drawImage(baseImg, offsetX, offsetY, drawW, drawH);

      if (outputConfig.overlayUrl) {
        try {
          const overlayImg = await loadCorsSafeImage(
            eventCode,
            outputConfig.overlayUrl
          );
          ctx.drawImage(overlayImg, 0, 0, targetW, targetH);
        } catch (err) {
          console.warn('Overlay failed to composite:', err);
        }
      }

      const finalDataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const slug = (conceptTitle || 'result').toLowerCase().replace(/\s+/g, '-');
      link.href = finalDataUrl;
      link.download = `cekreks-${slug}-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Download composite failed:', err);
      const fallback = document.createElement('a');
      fallback.href = activePhotoUrl;
      fallback.download = `cekreks-result-${Date.now()}.png`;
      document.body.appendChild(fallback);
      fallback.click();
      document.body.removeChild(fallback);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <section className="w-full max-w-4xl flex flex-col items-center justify-center text-center space-y-5">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-tech font-bold tracking-widest uppercase">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>RESULT READY</span>
        </div>
        <h2 className="text-2xl md:text-3xl font-extrabold font-tech tracking-wider neon-text-purple uppercase">
          YOUR PHOTO RESULT
        </h2>
        <p className="text-[11px] font-tech text-purple-300/80 tracking-widest uppercase">
          {conceptTitle ? `${conceptTitle} • ` : ''}
          {outputConfig.aspectRatio} ({outputConfig.outputWidth}x{outputConfig.outputHeight} px)
        </p>
      </div>

      {/* Framed Result Preview: Foto berada di belakang PNG Bingkai Transparan */}
      <div
        style={{
          aspectRatio: `${outputConfig.outputWidth || 1205} / ${outputConfig.outputHeight || 1795}`,
        }}
        className="relative w-full max-w-[320px] sm:max-w-[360px] max-h-[56vh] rounded-2xl overflow-hidden neon-border-purple bg-black shadow-[0_0_40px_rgba(168,85,247,0.35)]"
      >
        {activePhotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={activePhotoUrl}
            alt="Generated Result"
            className="absolute inset-0 w-full h-full object-cover z-0"
          />
        ) : null}

        {outputConfig.overlayUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={outputConfig.overlayUrl}
            alt={outputConfig.overlayName || 'Frame Overlay'}
            className="absolute inset-0 w-full h-full object-fill pointer-events-none z-10"
          />
        )}
      </div>

      {/* Pilihan jika mode konvensional menghasilkan lebih dari 1 foto */}
      {shots.length > 1 && (
        <div className="flex items-center justify-center gap-2">
          {shots.map((shot, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSelectedShotIdx(idx)}
              className={`w-12 h-14 rounded-lg overflow-hidden border-2 transition cursor-pointer ${
                selectedShotIdx === idx
                  ? 'border-purple-400 scale-105'
                  : 'border-white/20 opacity-60 hover:opacity-100'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shot} alt={`Shot ${idx + 1}`} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => void handleDownloadComposite()}
          disabled={isDownloading}
          className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl neon-btn-purple text-white font-tech text-xs font-bold tracking-widest uppercase cursor-pointer disabled:opacity-60"
        >
          {isDownloading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          <span>{isDownloading ? 'MENYIAPKAN...' : 'DOWNLOAD PHOTO'}</span>
        </button>

        {onRetake && (
          <button
            type="button"
            onClick={onRetake}
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-black/70 hover:bg-black border border-white/20 text-gray-200 hover:text-white font-tech text-xs font-bold tracking-wider uppercase cursor-pointer transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>FOTO ULANG</span>
          </button>
        )}

        <button
          type="button"
          onClick={onFinishSession}
          className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-emerald-600/80 hover:bg-emerald-500 text-white font-tech text-xs font-bold tracking-wider uppercase cursor-pointer transition"
        >
          <span>SELESAI</span>
        </button>
      </div>

      {displayedRemaining !== null && (
        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-gray-400">
          <Clock className="w-3.5 h-3.5 text-purple-400" />
          <span>Auto reset dalam {displayedRemaining} detik</span>
        </div>
      )}
    </section>
  );
}
