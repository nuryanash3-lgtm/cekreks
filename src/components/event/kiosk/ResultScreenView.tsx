'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Loader2,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Video,
  X,
} from 'lucide-react';
import {
  DEFAULT_GUEST_DOWNLOAD_CONFIG,
  type EventOutputConfig,
  type GuestDownloadConfig,
} from '@/lib/event-settings-types';

interface ResultScreenViewProps {
  eventCode: string;
  eventTitle?: string;
  photoUrl: string;
  originalPhotoUrl?: string | null;
  capturedShots?: string[];
  conceptTitle?: string;
  outputConfig: EventOutputConfig;
  guestConfig?: GuestDownloadConfig;
  autoResetSeconds?: number | null;
  regenCount?: number;
  onRegenerate?: () => Promise<void> | void;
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

function formatDownloadFilename(
  pattern: string,
  eventTitle: string,
  eventCode: string,
  conceptTitle: string,
  ext: string
): string {
  const today = new Date().toISOString().slice(0, 10);
  const safeEvent = (eventTitle || 'Cekreks').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeConcept = (conceptTitle || 'Photo').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const sessionId = `${eventCode || 'EVT'}-${Date.now().toString().slice(-6)}`;

  const raw = (pattern || '').trim();
  if (!raw) {
    return `cekreks-${safeConcept.toLowerCase()}-${Date.now()}.${ext}`;
  }

  const resolved = raw
    .replace(/\[EventName\]/gi, safeEvent)
    .replace(/\[Nama\]/gi, 'Guest')
    .replace(/\[Date\]/gi, today)
    .replace(/\[SessionID\]/gi, sessionId)
    .replace(/[^a-zA-Z0-9_.-]+/g, '_');

  return `${resolved}.${ext}`;
}

export default function ResultScreenView({
  eventCode,
  eventTitle = 'CEKREKS EVENT',
  photoUrl,
  originalPhotoUrl = null,
  capturedShots = [],
  conceptTitle,
  outputConfig,
  guestConfig = DEFAULT_GUEST_DOWNLOAD_CONFIG,
  autoResetSeconds = null,
  regenCount = 0,
  onRegenerate,
  onRetake,
  onFinishSession,
}: ResultScreenViewProps) {
  const shots = capturedShots.length > 0 ? capturedShots : [photoUrl];
  const [selectedShotIdx, setSelectedShotIdx] = useState(0);
  const [isShowingOriginal, setIsShowingOriginal] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [flashActive, setFlashActive] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(
    autoResetSeconds && autoResetSeconds > 0 ? autoResetSeconds : null
  );
  const autoSavedUrlRef = useRef<string | null>(null);

  const activeAiUrl = shots[selectedShotIdx] || photoUrl;
  const displayedPhotoUrl =
    isShowingOriginal && originalPhotoUrl ? originalPhotoUrl : activeAiUrl;

  const displayedRemaining =
    autoResetSeconds && autoResetSeconds > 0 ? remainingSeconds : null;

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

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

  const buildCompositeDataUrl = useCallback(
    async (
      sourceUrl: string,
      format: 'JPG' | 'PNG' | 'WEBP',
      includeOverlay: boolean
    ): Promise<string> => {
      const targetW = outputConfig.outputWidth || 1205;
      const targetH = outputConfig.outputHeight || 1795;

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported');

      ctx.fillStyle = '#09090d';
      ctx.fillRect(0, 0, targetW, targetH);

      const baseImg = await loadCorsSafeImage(eventCode, sourceUrl);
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

      if (includeOverlay && outputConfig.overlayUrl) {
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

      const mime =
        format === 'JPG'
          ? 'image/jpeg'
          : format === 'WEBP'
            ? 'image/webp'
            : 'image/png';
      return canvas.toDataURL(mime, 0.92);
    },
    [eventCode, outputConfig.outputHeight, outputConfig.outputWidth, outputConfig.overlayUrl]
  );

  const handleDownloadComposite = useCallback(
    async (overrideFormat?: 'JPG' | 'PNG' | 'WEBP', silent = false) => {
      if (!displayedPhotoUrl || isDownloading) return;
      const targetFormat = overrideFormat ?? guestConfig.autoSaveFormat ?? 'PNG';
      const ext = targetFormat.toLowerCase();
      setIsDownloading(true);
      try {
        const finalDataUrl = await buildCompositeDataUrl(
          displayedPhotoUrl,
          targetFormat,
          !isShowingOriginal
        );
        const link = document.createElement('a');
        link.href = finalDataUrl;
        link.download = formatDownloadFilename(
          guestConfig.filePattern,
          eventTitle,
          eventCode,
          conceptTitle || 'result',
          ext
        );
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        if (!silent) {
          showNotice(`Foto tersimpan (.${targetFormat})`);
        }
      } catch (err) {
        console.error('Download composite failed:', err);
        const fallback = document.createElement('a');
        fallback.href = displayedPhotoUrl;
        fallback.download = formatDownloadFilename(
          guestConfig.filePattern,
          eventTitle,
          eventCode,
          conceptTitle || 'result',
          ext
        );
        document.body.appendChild(fallback);
        fallback.click();
        document.body.removeChild(fallback);
      } finally {
        setIsDownloading(false);
      }
    },
    [
      buildCompositeDataUrl,
      conceptTitle,
      displayedPhotoUrl,
      eventCode,
      eventTitle,
      guestConfig.autoSaveFormat,
      guestConfig.filePattern,
      isDownloading,
      isShowingOriginal,
      showNotice,
    ]
  );

  // Auto Save Image to PC on first appearance of a result photo
  useEffect(() => {
    if (!guestConfig.autoSaveToPc || !activeAiUrl) return;
    if (autoSavedUrlRef.current === activeAiUrl) return;
    autoSavedUrlRef.current = activeAiUrl;
    void handleDownloadComposite(guestConfig.autoSaveFormat, true).then(() => {
      showNotice(`Auto-Saved ke PC (.${guestConfig.autoSaveFormat})`);
    });
  }, [
    activeAiUrl,
    guestConfig.autoSaveFormat,
    guestConfig.autoSaveToPc,
    handleDownloadComposite,
    showNotice,
  ]);

  const handleRegenClick = async () => {
    if (isRegenerating) return;
    if (
      guestConfig.maxRegenerateCount > 0 &&
      regenCount >= guestConfig.maxRegenerateCount
    ) {
      showNotice(
        `Batas maksimal regenerate (${guestConfig.maxRegenerateCount}x) telah tercapai.`
      );
      return;
    }

    setIsRegenerating(true);
    setIsShowingOriginal(false);
    setFlashActive(true);
    setTimeout(() => setFlashActive(false), 380);
    try {
      await onRegenerate?.();
      showNotice(
        `Foto di-regenerate (${regenCount + 1}${
          guestConfig.maxRegenerateCount > 0
            ? `/${guestConfig.maxRegenerateCount}`
            : ''
        })`
      );
    } finally {
      setIsRegenerating(false);
    }
  };

  const handlePrintClick = async () => {
    if (isPrinting) return;
    setIsPrinting(true);
    try {
      const shouldPrintOrig =
        isShowingOriginal && guestConfig.printOriginalPhoto && Boolean(originalPhotoUrl);
      const sourceToPrint = shouldPrintOrig
        ? (originalPhotoUrl as string)
        : activeAiUrl;

      const printableUrl = await buildCompositeDataUrl(
        sourceToPrint,
        'PNG',
        !shouldPrintOrig
      );

      const printWin = window.open('', '_blank', 'width=800,height=900');
      if (printWin) {
        printWin.document.write(
          `<html><head><title>Print Photo</title><style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#000;}img{max-width:100%;max-height:100vh;object-fit:contain;}</style></head><body><img src="${printableUrl}" onload="window.print();window.close();" /></body></html>`
        );
        printWin.document.close();
      } else {
        window.print();
      }

      showNotice(
        shouldPrintOrig
          ? 'Mencetak FOTO ORIGINAL...'
          : 'Mencetak HASIL AI PHOTO...'
      );

      if (guestConfig.autoReturnAfterPrint) {
        setTimeout(() => {
          onFinishSession();
        }, 1200);
      }
    } finally {
      setIsPrinting(false);
    }
  };

  const handleGenerateVideoClick = () => {
    showNotice('Memproses AI Motion Video Loop (MP4)...');
  };

  const boxScaleRatio = (guestConfig.resultBoxSize || 75) / 100;
  const maxBoxWidthPx = Math.round(440 * boxScaleRatio);
  const isRightSide =
    guestConfig.actionPlacement === 'inside' &&
    guestConfig.insidePosition === 'right';

  const actionButtons = [
    guestConfig.showRegenerateBtn
      ? {
          id: 'regen',
          label: isRegenerating ? 'REGEN...' : 'REGEN',
          icon: RefreshCw,
          cls: 'bg-purple-600 hover:bg-purple-500 text-white',
          onClick: () => void handleRegenClick(),
          disabled: isRegenerating,
        }
      : null,
    guestConfig.showPrintBtn
      ? {
          id: 'print',
          label: isPrinting ? 'PRINTING...' : 'PRINT',
          icon: Printer,
          cls: 'bg-blue-600 hover:bg-blue-500 text-white',
          onClick: () => void handlePrintClick(),
          disabled: isPrinting,
        }
      : null,
    guestConfig.showVideoBtn
      ? {
          id: 'video',
          label: 'VIDEO',
          icon: Video,
          cls: 'bg-pink-600 hover:bg-pink-500 text-white',
          onClick: handleGenerateVideoClick,
          disabled: false,
        }
      : null,
    guestConfig.showOriginalBtn
      ? {
          id: 'original',
          label: isShowingOriginal ? 'AI RESULT' : 'ORIGINAL',
          icon: Eye,
          cls: isShowingOriginal
            ? 'bg-amber-500 text-black'
            : 'bg-zinc-800/90 hover:bg-zinc-700 text-white',
          onClick: () => {
            if (!originalPhotoUrl) {
              showNotice('Foto original tidak tersedia untuk sesi ini.');
              return;
            }
            setIsShowingOriginal((prev) => !prev);
          },
          disabled: false,
        }
      : null,
    guestConfig.showDownloadBtn
      ? {
          id: 'download',
          label: isDownloading ? 'SAVING...' : 'DOWNLOAD',
          icon: Download,
          cls: 'bg-emerald-600 hover:bg-emerald-500 text-white',
          onClick: () => void handleDownloadComposite(),
          disabled: isDownloading,
        }
      : null,
  ].filter(Boolean) as {
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    cls: string;
    onClick: () => void;
    disabled: boolean;
  }[];

  const renderActionButtons = () =>
    actionButtons.map((btn) => {
      const IconComp = btn.icon;
      return (
        <button
          key={btn.id}
          type="button"
          disabled={btn.disabled}
          onClick={btn.onClick}
          title={btn.label}
          className={`${btn.cls} ${
            isRightSide ? 'p-2.5 w-10 h-10' : 'px-3.5 py-2'
          } rounded-xl shadow-lg backdrop-blur-md border border-white/15 flex items-center justify-center gap-1.5 font-tech text-[10px] font-bold tracking-wider uppercase transition active:scale-95 cursor-pointer disabled:opacity-60`}
        >
          <IconComp
            className={`w-3.5 h-3.5 shrink-0 ${
              btn.id === 'regen' && isRegenerating ? 'animate-spin' : ''
            }`}
          />
          {!isRightSide && <span>{btn.label}</span>}
        </button>
      );
    });

  return (
    <section className="w-full max-w-4xl flex flex-col items-center justify-center text-center space-y-4">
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

      {/* Framed Result Container scaled by Result Box Size */}
      <div
        style={{ maxWidth: `${maxBoxWidthPx}px` }}
        className="w-full flex flex-col items-center"
      >
        <div
          style={{
            aspectRatio: `${outputConfig.outputWidth || 1205} / ${outputConfig.outputHeight || 1795}`,
          }}
          className="relative w-full max-h-[58vh] rounded-2xl overflow-hidden neon-border-purple bg-black shadow-[0_0_40px_rgba(168,85,247,0.35)]"
        >
          {/* Flash overlay for Regenerate */}
          <div
            className={`absolute inset-0 bg-white z-30 pointer-events-none transition-opacity duration-300 ${
              flashActive ? 'opacity-90' : 'opacity-0'
            }`}
          />

          {displayedPhotoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={displayedPhotoUrl}
              alt="Generated Result"
              className="absolute inset-0 w-full h-full object-cover z-0"
            />
          ) : null}

          {!isShowingOriginal && outputConfig.overlayUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={outputConfig.overlayUrl}
              alt={outputConfig.overlayName || 'Frame Overlay'}
              className="absolute inset-0 w-full h-full object-fill pointer-events-none z-10"
            />
          )}

          {/* Mode Badge */}
          <div className="absolute top-3 left-3 z-20 bg-black/70 backdrop-blur-md border border-white/15 px-2.5 py-1 rounded-full text-[10px] font-tech tracking-wider text-purple-300 uppercase">
            {isShowingOriginal ? 'ORIGINAL CAPTURE' : 'AI RESULT'}
          </div>

          {/* Regen Counter Badge */}
          {guestConfig.showRegenerateBtn && guestConfig.maxRegenerateCount > 0 && (
            <div className="absolute top-3 right-3 z-20 bg-purple-600/90 backdrop-blur-md px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white">
              Regen: {regenCount}/{guestConfig.maxRegenerateCount}
            </div>
          )}

          {/* QR Code Overlay */}
          {guestConfig.showQrCode && (
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              title="Scan QR Code untuk download di HP"
              className={`absolute right-3 z-20 bg-white p-1.5 rounded-xl shadow-xl hover:scale-105 transition cursor-pointer ${
                guestConfig.showRegenerateBtn && guestConfig.maxRegenerateCount > 0
                  ? 'top-10'
                  : 'top-3'
              }`}
            >
              <QrCode className="w-9 h-9 text-zinc-900" />
            </button>
          )}

          {/* INSIDE BOX ACTION BAR */}
          {guestConfig.actionPlacement === 'inside' && actionButtons.length > 0 && (
            <div
              className={`absolute z-20 p-3 flex items-center justify-center gap-2 ${
                guestConfig.insidePosition === 'bottom'
                  ? 'inset-x-0 bottom-0 flex-row flex-wrap bg-gradient-to-t from-black/90 via-black/50 to-transparent'
                  : guestConfig.insidePosition === 'top'
                    ? 'inset-x-0 top-0 pt-11 flex-row flex-wrap bg-gradient-to-b from-black/90 via-black/50 to-transparent'
                    : 'inset-y-0 right-0 flex-col bg-gradient-to-l from-black/85 via-black/40 to-transparent'
              }`}
            >
              {renderActionButtons()}
            </div>
          )}
        </div>

        {/* BELOW BOX ACTION BAR */}
        {guestConfig.actionPlacement === 'below' && actionButtons.length > 0 && (
          <div className="w-full pt-3 flex items-center justify-center gap-2 flex-wrap">
            {renderActionButtons()}
          </div>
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

      {statusNotice && (
        <div className="px-4 py-2 rounded-xl bg-purple-950/80 border border-purple-500/40 text-xs font-medium text-purple-200">
          {statusNotice}
        </div>
      )}

      {/* Session Controls (Retake & Selesai) */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {onRetake && (
          <button
            type="button"
            onClick={onRetake}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-black/70 hover:bg-black border border-white/20 text-gray-200 hover:text-white font-tech text-xs font-bold tracking-wider uppercase cursor-pointer transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>FOTO ULANG</span>
          </button>
        )}

        <button
          type="button"
          onClick={onFinishSession}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600/85 hover:bg-emerald-500 text-white font-tech text-xs font-bold tracking-wider uppercase cursor-pointer transition"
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

      {/* QR Code Modal */}
      {qrModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#110d1b] border border-purple-500/50 rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-tech text-sm font-bold tracking-wider text-white uppercase">
                {guestConfig.headerText || 'YOUR DIGITAL ART'}
              </h3>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-purple-300 uppercase tracking-wider">
              {guestConfig.subText || eventTitle}
            </p>
            <div className="bg-white p-4 rounded-2xl inline-flex items-center justify-center mx-auto">
              <QrCode className="w-36 h-36 text-zinc-900" />
            </div>
            <p className="text-[11px] text-zinc-400">
              Pindai QR Code untuk mengunduh foto di perangkat tamu.
            </p>
            <button
              type="button"
              onClick={() => void handleDownloadComposite()}
              disabled={isDownloading}
              className="w-full py-2.5 rounded-xl neon-btn-purple text-white font-tech text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{guestConfig.dlPhotoText || 'DOWNLOAD PHOTO'}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
