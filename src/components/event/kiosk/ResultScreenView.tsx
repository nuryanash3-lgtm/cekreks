'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Loader2,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Share2,
  Video,
  X,
} from 'lucide-react';
import {
  DEFAULT_GUEST_DOWNLOAD_CONFIG,
  DEFAULT_PRINT_SETTINGS_CONFIG,
  type EventOutputConfig,
  type GuestDownloadConfig,
  type PrintSettingsConfig,
} from '@/lib/event-settings-types';
import {
  compositeOutputImage,
  formatDownloadFilename,
} from '@/lib/booth-composite';
import { executeBoothPrint } from '@/lib/printer-client';
import QrCodeImage from '@/components/event/kiosk/QrCodeImage';

interface ResultScreenViewProps {
  eventCode: string;
  eventTitle?: string;
  photoUrl: string;
  qrShareUrl?: string | null;
  originalPhotoUrl?: string | null;
  capturedShots?: string[];
  conceptTitle?: string;
  outputConfig: EventOutputConfig;
  guestConfig?: GuestDownloadConfig;
  printConfig?: PrintSettingsConfig;
  autoResetSeconds?: number | null;
  regenCount?: number;
  saveStatus?: 'idle' | 'saving' | 'saved' | 'error';
  saveError?: string | null;
  onRetrySave?: () => void;
  onRegenerate?: () => Promise<void> | void;
  onRetake?: () => void;
  onFinishSession: () => void;
}

export default function ResultScreenView({
  eventCode,
  eventTitle = 'CEKREKS EVENT',
  photoUrl,
  qrShareUrl = null,
  originalPhotoUrl = null,
  capturedShots = [],
  conceptTitle,
  outputConfig,
  guestConfig = DEFAULT_GUEST_DOWNLOAD_CONFIG,
  printConfig = DEFAULT_PRINT_SETTINGS_CONFIG,
  autoResetSeconds = null,
  regenCount = 0,
  saveStatus = 'idle',
  saveError = null,
  onRetrySave,
  onRegenerate,
  onRetake,
  onFinishSession,
}: ResultScreenViewProps) {
  const shots = useMemo(
    () => (capturedShots.length > 0 ? capturedShots : [photoUrl]),
    [capturedShots, photoUrl]
  );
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
  const [sessionPrintCount, setSessionPrintCount] = useState(0);
  const autoSavedUrlRef = useRef<string | null>(null);
  const autoPrintedUrlRef = useRef<string | null>(null);
  const onFinishSessionRef = useRef(onFinishSession);

  useEffect(() => {
    onFinishSessionRef.current = onFinishSession;
  }, [onFinishSession]);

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
        return prev > 0 ? prev - 1 : 0;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [autoResetSeconds]);

  useEffect(() => {
    if (autoResetSeconds && autoResetSeconds > 0 && remainingSeconds === 0) {
      onFinishSessionRef.current();
    }
  }, [autoResetSeconds, remainingSeconds]);

  const handleDownloadComposite = useCallback(
    async (overrideFormat?: 'JPG' | 'PNG' | 'WEBP', silent = false) => {
      if (!displayedPhotoUrl || isDownloading) return;
      const targetFormat = overrideFormat ?? guestConfig.autoSaveFormat ?? 'PNG';
      const ext = targetFormat.toLowerCase();
      setIsDownloading(true);
      try {
        const finalDataUrl = await compositeOutputImage({
          eventCode,
          sourceUrl: displayedPhotoUrl,
          shots: !isShowingOriginal ? shots : undefined,
          outputConfig,
          format: targetFormat,
          includeOverlay: !isShowingOriginal,
        });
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
      conceptTitle,
      displayedPhotoUrl,
      eventCode,
      eventTitle,
      guestConfig.autoSaveFormat,
      guestConfig.filePattern,
      isDownloading,
      isShowingOriginal,
      outputConfig,
      shots,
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

  const runPrintJob = useCallback(
    async ({
      isAuto,
      currentSessionPrints,
      onAutoReturn,
    }: {
      isAuto: boolean;
      currentSessionPrints: number;
      onAutoReturn: () => void;
    }) => {
      if (!activeAiUrl || !printConfig.enablePrinting) {
        if (!isAuto && !printConfig.enablePrinting) {
          showNotice('Fitur cetak dinonaktifkan di Print Settings.');
        }
        return;
      }

      setIsPrinting(true);
      try {
        const shouldPrintOrig =
          !isAuto &&
          isShowingOriginal &&
          guestConfig.printOriginalPhoto &&
          Boolean(originalPhotoUrl);
        const sourceToPrint = shouldPrintOrig
          ? (originalPhotoUrl as string)
          : activeAiUrl;

        showNotice(
          isAuto
            ? 'Print Automatically aktif: menyiapkan cetak...'
            : shouldPrintOrig
              ? 'Menyiapkan cetak FOTO ORIGINAL...'
              : 'Menyiapkan cetak HASIL AI PHOTO...'
        );

        const printableUrl = await compositeOutputImage({
          eventCode,
          sourceUrl: sourceToPrint,
          shots: !shouldPrintOrig ? shots : undefined,
          outputConfig,
          format: 'PNG',
          includeOverlay: !shouldPrintOrig,
        });

        const result = await executeBoothPrint({
          eventCode,
          eventTitle,
          imageDataUrl: printableUrl,
          printConfig,
          copies: 1,
          sessionPrintCount: currentSessionPrints,
        });

        if (result.ok) {
          setSessionPrintCount((prev) => prev + (result.copies ?? 1));
          showNotice(
            isAuto ? `Auto-Print: ${result.message}` : result.message
          );
          if (guestConfig.autoReturnAfterPrint) {
            setTimeout(() => {
              onAutoReturn();
            }, 1200);
          }
        } else {
          showNotice(result.message);
        }
      } catch (err) {
        console.error('Print failed:', err);
        showNotice('Gagal mencetak foto. Periksa koneksi printer.');
      } finally {
        setIsPrinting(false);
      }
    },
    [
      activeAiUrl,
      eventCode,
      eventTitle,
      guestConfig.autoReturnAfterPrint,
      guestConfig.printOriginalPhoto,
      isShowingOriginal,
      originalPhotoUrl,
      outputConfig,
      printConfig,
      shots,
      showNotice,
    ]
  );

  // Print Automatically when Your Photo Result screen appears
  useEffect(() => {
    if (!printConfig.enablePrinting || !printConfig.printAuto || !activeAiUrl) {
      return;
    }
    if (autoPrintedUrlRef.current === activeAiUrl) {
      return;
    }
    autoPrintedUrlRef.current = activeAiUrl;
    const timer = setTimeout(() => {
      void runPrintJob({
        isAuto: true,
        currentSessionPrints: 0,
        onAutoReturn: () => onFinishSessionRef.current(),
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [
    activeAiUrl,
    printConfig.enablePrinting,
    printConfig.printAuto,
    runPrintJob,
  ]);

  const handlePrintClick = async () => {
    if (isPrinting) return;
    await runPrintJob({
      isAuto: false,
      currentSessionPrints: sessionPrintCount,
      onAutoReturn: onFinishSession,
    });
  };

  const handleGenerateVideoClick = () => {
    showNotice('Memproses AI Motion Video Loop (MP4)...');
  };

  const handleShareClick = async () => {
    const shareTarget = qrShareUrl || activeAiUrl;
    if (!shareTarget) {
      showNotice('Link foto belum tersedia untuk dibagikan.');
      return;
    }
    const shareUrl =
      typeof window !== 'undefined'
        ? new URL(shareTarget, window.location.origin).href
        : shareTarget;

    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: eventTitle || 'Cekreks Photo',
          url: shareUrl,
        });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      showNotice('Link foto berhasil disalin untuk dibagikan!');
    } catch {
      showNotice('Link foto siap dibagikan.');
    }
  };

  const boxScaleRatio = (guestConfig.resultBoxSize || 75) / 100;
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
    printConfig.enablePrinting &&
    printConfig.showButton &&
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
    guestConfig.showShareBtn
      ? {
          id: 'share',
          label: 'SHARE',
          icon: Share2,
          cls: 'bg-cyan-600 hover:bg-cyan-500 text-white',
          onClick: () => void handleShareClick(),
          disabled: false,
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

  // Maximize photo display area according to Guest Download Page Result Box Size & Aspect Ratio
  const aspectW = outputConfig.outputWidth || 1205;
  const aspectH = outputConfig.outputHeight || 1795;
  const activeSlots =
    !isShowingOriginal &&
    Array.isArray(outputConfig.photoSlots) &&
    outputConfig.photoSlots.length > 0
      ? outputConfig.photoSlots
      : null;

  const hasBelowActionBar =
    guestConfig.actionPlacement === 'below' && actionButtons.length > 0;
  const hasMultiShots = shots.length > 1 && !activeSlots;
  const baseMaxVh = 78 - (hasBelowActionBar ? 6 : 0) - (hasMultiShots ? 7 : 0);
  const targetVh = Number((baseMaxVh * boxScaleRatio).toFixed(2));
  const targetVw = Math.round(94 * boxScaleRatio);

  const effectiveQrValue = qrShareUrl || activeAiUrl;

  return (
    <section className="w-full max-w-[96vw] flex flex-col items-center justify-center text-center gap-2.5 sm:gap-3">
      <div className="space-y-0.5">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-tech font-bold tracking-widest uppercase">
            <CheckCircle2 className="w-3 h-3" />
            <span>RESULT READY</span>
          </div>
          {saveStatus === 'saving' && (
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-purple-500/15 border border-purple-400/40 text-purple-200 text-[10px] font-tech font-bold tracking-widest uppercase">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Menyimpan ke galeri...</span>
            </div>
          )}
        </div>
        <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold font-tech tracking-wider neon-text-purple uppercase leading-tight">
          YOUR PHOTO RESULT
        </h2>
        <p className="text-[10px] sm:text-[11px] font-tech text-purple-300/80 tracking-widest uppercase">
          {conceptTitle ? `${conceptTitle} • ` : ''}
          {aspectW}x{aspectH} px • {guestConfig.resultBoxSize}%
        </p>
      </div>

      {/* Maximized Framed Result Container scaled proportionally by Result Box Size */}
      <div className="w-full flex flex-col items-center">
        <div
          style={{
            aspectRatio: `${aspectW} / ${aspectH}`,
            width: `min(${targetVw}vw, calc(${targetVh}dvh * ${aspectW} / ${aspectH}))`,
            maxHeight: `${targetVh}dvh`,
          }}
          className="relative rounded-2xl overflow-hidden neon-border-purple bg-black shadow-[0_0_40px_rgba(168,85,247,0.35)] transition-all duration-300"
        >
          {/* Flash overlay for Regenerate */}
          <div
            className={`absolute inset-0 bg-white z-30 pointer-events-none transition-opacity duration-300 ${
              flashActive ? 'opacity-90' : 'opacity-0'
            }`}
          />

          {activeSlots ? (
            activeSlots.map((slot, idx) => {
              const slotSrc =
                shots[idx] ?? shots[shots.length - 1] ?? displayedPhotoUrl;
              if (!slotSrc) return null;
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={slot.slotIndex}
                  src={slotSrc}
                  alt={`Slot ${slot.slotIndex}`}
                  style={{
                    left: `${slot.x}%`,
                    top: `${slot.y}%`,
                    width: `${slot.width}%`,
                    height: `${slot.height}%`,
                    transform: slot.rotation
                      ? `rotate(${slot.rotation}deg)`
                      : undefined,
                  }}
                  className="absolute object-cover z-0"
                />
              );
            })
          ) : displayedPhotoUrl ? (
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
        {hasBelowActionBar && (
          <div className="w-full pt-2.5 flex items-center justify-center gap-2 flex-wrap">
            {renderActionButtons()}
          </div>
        )}
      </div>

      {/* Pilihan jika mode konvensional menghasilkan lebih dari 1 foto */}
      {hasMultiShots && (
        <div className="flex items-center justify-center gap-2">
          {shots.map((shot, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSelectedShotIdx(idx)}
              className={`w-11 h-12 rounded-lg overflow-hidden border-2 transition cursor-pointer ${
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

      {saveStatus === 'error' && (
        <div className="max-w-md w-full px-3.5 py-2 rounded-xl bg-red-950/85 border border-red-500/50 text-xs text-red-200 flex items-center justify-between gap-3 text-left">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span className="break-words">
              {saveError || 'Gagal menyimpan foto ke galeri.'}
            </span>
          </div>
          {onRetrySave && (
            <button
              type="button"
              onClick={onRetrySave}
              className="shrink-0 px-2.5 py-1 rounded-lg bg-red-500/25 hover:bg-red-500/40 border border-red-400/40 text-[11px] font-tech font-bold uppercase tracking-wider text-red-100 cursor-pointer transition"
            >
              Simpan Ulang
            </button>
          )}
        </div>
      )}

      {statusNotice && (
        <div className="px-4 py-1.5 rounded-xl bg-purple-950/80 border border-purple-500/40 text-xs font-medium text-purple-200">
          {statusNotice}
        </div>
      )}

      {/* Session Controls (Retake & Selesai) */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {onRetake && (
          <button
            type="button"
            onClick={onRetake}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-black/70 hover:bg-black border border-white/20 text-gray-200 hover:text-white font-tech text-xs font-bold tracking-wider uppercase cursor-pointer transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>FOTO ULANG</span>
          </button>
        )}

        <button
          type="button"
          onClick={onFinishSession}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600/85 hover:bg-emerald-500 text-white font-tech text-xs font-bold tracking-wider uppercase cursor-pointer transition"
        >
          <span>SELESAI</span>
        </button>

        {displayedRemaining !== null && (
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-gray-400">
            <Clock className="w-3.5 h-3.5 text-purple-400" />
            <span>Auto reset {displayedRemaining}d</span>
          </div>
        )}
      </div>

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
            <div className="bg-white p-3 rounded-2xl inline-flex items-center justify-center mx-auto">
              <QrCodeImage value={effectiveQrValue} size={160} />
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
