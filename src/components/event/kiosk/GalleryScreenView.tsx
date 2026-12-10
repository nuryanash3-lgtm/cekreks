'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Eye,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import {
  DEFAULT_GUEST_DOWNLOAD_CONFIG,
  type EventOutputConfig,
  type GuestDownloadConfig,
} from '@/lib/event-settings-types';
import {
  compositeOutputImage,
  formatDownloadFilename,
  triggerImageFileDownload,
  type GalleryPhotoItem,
} from '@/lib/booth-composite';
import QrCodeImage from '@/components/event/kiosk/QrCodeImage';

interface GalleryScreenViewProps {
  eventCode: string;
  eventTitle?: string;
  photos: GalleryPhotoItem[];
  isLoading?: boolean;
  outputConfig: EventOutputConfig;
  guestConfig?: GuestDownloadConfig;
  onNewPhoto: () => void;
  onRegeneratePhoto?: (photo: GalleryPhotoItem) => Promise<GalleryPhotoItem | null>;
  onPreviewOpenChange?: (isOpen: boolean) => void;
}

interface ToastItem {
  id: number;
  message: string;
  type: 'info' | 'success' | 'print';
}

export default function GalleryScreenView({
  eventCode,
  eventTitle = 'CEKREKS EVENT',
  photos,
  isLoading = false,
  outputConfig,
  guestConfig = DEFAULT_GUEST_DOWNLOAD_CONFIG,
  onNewPhoto,
  onRegeneratePhoto,
  onPreviewOpenChange,
}: GalleryScreenViewProps) {
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [isShowingOriginal, setIsShowingOriginal] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [regenCountMap, setRegenCountMap] = useState<Record<string, number>>({});
  const [variantIdxMap, setVariantIdxMap] = useState<Record<string, number>>({});
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback(
    (message: string, type: 'info' | 'success' | 'print' = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3000);
    },
    []
  );

  const activePhoto = photos.find((p) => p.id === activePhotoId) ?? null;

  const openPreviewModal = (photo: GalleryPhotoItem) => {
    setActivePhotoId(photo.id);
    setIsShowingOriginal(false);
    setQrModalOpen(false);
    onPreviewOpenChange?.(true);
  };

  const closePreviewModal = useCallback(() => {
    setActivePhotoId(null);
    setIsShowingOriginal(false);
    setQrModalOpen(false);
    onPreviewOpenChange?.(false);
  }, [onPreviewOpenChange]);

  useEffect(() => {
    return () => {
      onPreviewOpenChange?.(false);
    };
  }, [onPreviewOpenChange]);

  useEffect(() => {
    if (!activePhoto) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (qrModalOpen) {
          setQrModalOpen(false);
        } else {
          closePreviewModal();
        }
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activePhoto, qrModalOpen, closePreviewModal]);

  const getActiveAiImage = (photo: GalleryPhotoItem): string => {
    const variants =
      photo.regenVariants && photo.regenVariants.length > 0
        ? photo.regenVariants
        : [photo.aiImage];
    const idx = variantIdxMap[photo.id] ?? 0;
    return variants[idx % variants.length] || photo.aiImage;
  };

  const handleDownloadPhoto = async (
    photo: GalleryPhotoItem,
    useOriginal = false
  ) => {
    if (isDownloading) return;
    const format = guestConfig.autoSaveFormat || 'JPG';
    const ext = format.toLowerCase();
    const targetUrl =
      useOriginal && photo.originalImage
        ? photo.originalImage
        : getActiveAiImage(photo);

    setIsDownloading(true);
    showToast(`Mengunduh "${photo.title}"...`, 'info');
    try {
      const filename = formatDownloadFilename(
        guestConfig.filePattern,
        eventTitle,
        eventCode,
        photo.title,
        ext
      );
      await triggerImageFileDownload({
        url: targetUrl,
        filename,
        eventCode,
      });
      showToast(`Berhasil mengunduh ${photo.title}!`, 'success');
    } catch {
      showToast('Gagal mengunduh foto.', 'info');
    } finally {
      setIsDownloading(false);
    }
  };

  const handlePreviewRegen = async () => {
    if (!activePhoto || isRegenerating) return;
    const currentRegenCount = regenCountMap[activePhoto.id] ?? 0;
    if (
      guestConfig.maxRegenerateCount > 0 &&
      currentRegenCount >= guestConfig.maxRegenerateCount
    ) {
      showToast(
        `Batas maksimal regenerate (${guestConfig.maxRegenerateCount}x) telah tercapai.`,
        'info'
      );
      return;
    }

    setIsRegenerating(true);
    setIsShowingOriginal(false);
    try {
      if (onRegeneratePhoto) {
        const updated = await onRegeneratePhoto(activePhoto);
        if (updated) {
          setVariantIdxMap((prev) => ({ ...prev, [activePhoto.id]: 0 }));
        }
      } else {
        const variants = activePhoto.regenVariants || [activePhoto.aiImage];
        setVariantIdxMap((prev) => ({
          ...prev,
          [activePhoto.id]: ((prev[activePhoto.id] ?? 0) + 1) % variants.length,
        }));
      }

      setRegenCountMap((prev) => ({
        ...prev,
        [activePhoto.id]: currentRegenCount + 1,
      }));
      showToast('AI Transformation berhasil di-regenerate!', 'success');
    } catch {
      showToast('Gagal melakukan regenerate foto.', 'info');
    } finally {
      setIsRegenerating(false);
    }
  };

  const handlePreviewPrint = async () => {
    if (!activePhoto || isPrinting) return;
    setIsPrinting(true);
    try {
      const shouldPrintOrig =
        isShowingOriginal &&
        guestConfig.printOriginalPhoto &&
        Boolean(activePhoto.originalImage);
      const sourceUrl = shouldPrintOrig
        ? (activePhoto.originalImage as string)
        : getActiveAiImage(activePhoto);

      showToast(
        `Mengirim "${activePhoto.title}" ke antrean Printer Booth...`,
        'print'
      );

      let printableUrl = sourceUrl;
      try {
        printableUrl = await compositeOutputImage({
          eventCode,
          sourceUrl,
          outputConfig,
          format: 'PNG',
          includeOverlay: false,
        });
      } catch {
        // Fallback to direct image URL if CORS blocks canvas readback
      }

      const printWin = window.open('', '_blank', 'width=800,height=900');
      if (printWin) {
        printWin.document.write(
          `<html><head><title>Print Photo</title><style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#000;}img{max-width:100%;max-height:100vh;object-fit:contain;}</style></head><body><img src="${printableUrl}" onload="window.print();window.close();" /></body></html>`
        );
        printWin.document.close();
      } else {
        window.print();
      }

      showToast(
        shouldPrintOrig
          ? 'Mencetak Foto Original!'
          : 'Foto sedang dicetak (4R Glossy Paper)!',
        'success'
      );
    } finally {
      setIsPrinting(false);
    }
  };

  const handlePreviewOriginalToggle = () => {
    if (!activePhoto) return;
    if (!isShowingOriginal && !activePhoto.originalImage) {
      showToast('Foto original tidak tersedia untuk sesi ini.', 'info');
      return;
    }
    const next = !isShowingOriginal;
    setIsShowingOriginal(next);
    showToast(next ? 'Menampilkan Foto Original' : 'Menampilkan Hasil AI', 'info');
  };

  const handlePreviewVideo = () => {
    showToast('Memproses AI Motion Video Loop (MP4)...', 'info');
  };

  const activeAiUrl = activePhoto ? getActiveAiImage(activePhoto) : '';
  const activePreviewImg = activePhoto
    ? isShowingOriginal && activePhoto.originalImage
      ? activePhoto.originalImage
      : activeAiUrl
    : '';
  const activeRegenCount = activePhoto ? (regenCountMap[activePhoto.id] ?? 0) : 0;

  const isLandscapePreview = guestConfig.orientation === 'landscape';
  const isRightSide =
    guestConfig.actionPlacement === 'inside' &&
    guestConfig.insidePosition === 'right';

  const previewActionButtons = [
    guestConfig.showRegenerateBtn
      ? {
          id: 'regen',
          label: isRegenerating ? 'Regen...' : 'Regen',
          icon: RefreshCw,
          cls: 'bg-purple-600 hover:bg-purple-500 text-white',
          onClick: () => void handlePreviewRegen(),
          disabled: isRegenerating,
        }
      : null,
    guestConfig.showPrintBtn
      ? {
          id: 'print',
          label: isPrinting ? 'Printing...' : 'Print',
          icon: Printer,
          cls: 'bg-blue-600 hover:bg-blue-500 text-white',
          onClick: () => void handlePreviewPrint(),
          disabled: isPrinting,
        }
      : null,
    guestConfig.showVideoBtn
      ? {
          id: 'video',
          label: 'Video',
          icon: Video,
          cls: 'bg-pink-600 hover:bg-pink-500 text-white',
          onClick: handlePreviewVideo,
          disabled: false,
        }
      : null,
    guestConfig.showOriginalBtn
      ? {
          id: 'original',
          label: isShowingOriginal ? 'AI Result' : 'Original',
          icon: isShowingOriginal ? Sparkles : Eye,
          cls: isShowingOriginal
            ? 'bg-amber-500 hover:bg-amber-400 text-black'
            : 'bg-zinc-900/90 hover:bg-zinc-800 border border-white/20 text-white',
          onClick: handlePreviewOriginalToggle,
          disabled: false,
        }
      : null,
    guestConfig.showDownloadBtn
      ? {
          id: 'download',
          label: isDownloading ? 'Saving...' : 'Download',
          icon: Download,
          cls: 'bg-emerald-600 hover:bg-emerald-500 text-white',
          onClick: () => {
            if (activePhoto) {
              void handleDownloadPhoto(activePhoto, isShowingOriginal);
            }
          },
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

  const renderPreviewButtons = () =>
    previewActionButtons.map((btn) => {
      const IconComp = btn.icon;
      return (
        <button
          key={btn.id}
          type="button"
          disabled={btn.disabled}
          onClick={btn.onClick}
          title={btn.label}
          className={`${btn.cls} ${
            isRightSide
              ? 'w-9 h-9 p-2'
              : 'flex-1 min-w-[68px] py-2 px-2'
          } rounded-lg text-[11px] font-semibold shadow-md flex items-center justify-center gap-1 transition-all active:scale-95 cursor-pointer disabled:opacity-60`}
        >
          <IconComp
            className={`w-3 h-3 shrink-0 ${
              btn.id === 'regen' && isRegenerating ? 'animate-spin' : ''
            }`}
          />
          {!isRightSide && <span className="truncate">{btn.label}</span>}
        </button>
      );
    });

  const boxSizePct = guestConfig.resultBoxSize || 75;

  return (
    <section className="w-full max-w-5xl mx-auto px-2 sm:px-6 my-auto py-3">
      {/* Custom Neon Scrollbar & Glow */}
      <style jsx global>{`
        .gallery-text-glow {
          text-shadow: 0 0 14px rgba(192, 132, 252, 0.65);
        }
        .gallery-shadow-neon {
          box-shadow: 0 0 20px rgba(147, 51, 234, 0.5);
        }
        .gallery-shadow-card {
          box-shadow: 0 0 25px rgba(147, 51, 234, 0.25);
        }
        .gallery-custom-scrollbar::-webkit-scrollbar {
          width: 5px;
        }
        .gallery-custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.04);
          border-radius: 9999px;
        }
        .gallery-custom-scrollbar::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, #c084fc 0%, #9333ea 50%, #6b21a8 100%);
          border-radius: 9999px;
          box-shadow: 0 0 10px rgba(168, 85, 247, 0.8);
        }
      `}</style>

      {/* Header Title & New Photo CTA */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div className="text-left">
          <h1 className="font-tech text-2xl sm:text-3xl font-bold tracking-wider text-white gallery-text-glow uppercase">
            CEKREKS.ID GALLERY
          </h1>
          <p className="text-[11px] sm:text-xs font-tech tracking-widest text-gray-400 mt-1 uppercase">
            YOUR AI TRANSFORMATIONS &amp; SAVED BOOTH PHOTOS
          </p>
        </div>

        <button
          type="button"
          onClick={onNewPhoto}
          className="self-start sm:self-auto flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 text-white font-tech text-xs font-semibold tracking-wider gallery-shadow-neon transition-all active:scale-95 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>NEW PHOTO</span>
        </button>
      </div>

      {/* Scrollable Photo Grid Container */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 max-h-[64vh] overflow-y-auto pr-2.5 gallery-custom-scrollbar pb-4">
        {isLoading ? (
          <div className="col-span-full py-16 flex flex-col items-center justify-center gap-3 text-purple-300">
            <Loader2 className="w-7 h-7 animate-spin" />
            <span className="font-tech text-xs tracking-widest uppercase">
              MEMUAT GALERI DARI DATABASE...
            </span>
          </div>
        ) : photos.length === 0 ? (
          <div className="col-span-full py-16 px-4 rounded-2xl border border-dashed border-white/15 bg-[#0c0b13]/70 flex flex-col items-center justify-center text-center gap-3">
            <p className="font-tech text-sm tracking-wider text-gray-300 uppercase">
              BELUM ADA FOTO TERSIMPAN
            </p>
            <p className="text-xs text-gray-500 max-w-md">
              Setiap foto hasil sesi photobooth akan otomatis tersimpan ke database dan tampil di sini.
            </p>
            <button
              type="button"
              onClick={onNewPhoto}
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 text-white font-tech text-xs font-semibold tracking-wider gallery-shadow-neon transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>MULAI FOTO PERTAMA</span>
            </button>
          </div>
        ) : (
          photos.map((photo, idx) => {
            const isFeatured = Boolean(photo.featured ?? idx === 0);
            const displayUrl = getActiveAiImage(photo);

            return (
              <div
                key={photo.id}
                className={`group relative rounded-xl overflow-hidden bg-[#0c0b13] border transition-all duration-300 flex flex-col ${
                  isFeatured
                    ? 'border-purple-500/80 gallery-shadow-card'
                    : 'border-white/10 hover:border-purple-500/60 hover:shadow-[0_0_25px_rgba(147,51,234,0.25)]'
                }`}
              >
                {/* Photo Image Wrapper */}
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-zinc-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={displayUrl}
                    alt={photo.title}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />

                  {/* Hover / Center Action Overlay (Download & Eye Preview Icons) */}
                  <div className="absolute inset-0 bg-black/35 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleDownloadPhoto(photo, false)}
                      title="Download Foto"
                      aria-label={`Download ${photo.title}`}
                      className="w-10 h-10 rounded-full bg-black/80 hover:bg-purple-600 border border-white/20 text-white flex items-center justify-center shadow-lg transition-all hover:scale-110 active:scale-95 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => openPreviewModal(photo)}
                      title="Lihat Interactive Preview"
                      aria-label={`Preview ${photo.title}`}
                      className="w-10 h-10 rounded-full bg-black/80 hover:bg-purple-600 border border-white/20 text-white flex items-center justify-center shadow-lg transition-all hover:scale-110 active:scale-95 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Bottom Card Footer */}
                <div
                  className={`p-3 text-left border-t border-white/5 ${
                    isFeatured
                      ? 'bg-gradient-to-r from-purple-950/90 to-[#140e24]'
                      : 'bg-[#09080f]'
                  }`}
                >
                  <h3 className="font-tech text-[11px] font-bold tracking-wider text-white truncate uppercase">
                    {photo.title}
                  </h3>
                  <p className="text-[9px] font-tech tracking-widest text-purple-300/70 mt-0.5 uppercase">
                    {photo.timestamp}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ===================================================================== */}
      {/* MODAL 1: INTERACTIVE PHOTOBOOTH SCREEN PREVIEW (Synced w/ Guest Config) */}
      {/* ===================================================================== */}
      {activePhoto && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md p-3 sm:p-6">
          <button
            type="button"
            onClick={closePreviewModal}
            aria-label="Tutup Preview"
            className="fixed top-4 right-4 sm:top-6 sm:right-6 p-2.5 rounded-full bg-white/15 hover:bg-red-500/25 border border-white/20 hover:border-red-500/50 text-white transition-all z-[110] cursor-pointer shadow-lg"
          >
            <X className="w-5 h-5" />
          </button>

          <div
            className={`flex flex-col items-center w-full ${
              isLandscapePreview ? 'max-w-2xl' : 'max-w-md'
            }`}
          >
            <h2 className="font-tech text-xl sm:text-2xl font-bold tracking-[0.25em] text-white mb-2.5">
              PREVIEW
            </h2>
            <div className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/[0.04] border border-white/10 mb-4">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[11px] sm:text-xs text-gray-300 font-medium">
                Interactive Photobooth Screen (Sesuai Pengaturan Guest Download Page)
              </span>
            </div>

            {/* Kiosk Outer Frame */}
            <div
              className={`relative w-full rounded-[2rem] border-2 border-purple-700/70 shadow-[0_0_40px_rgba(147,51,234,0.3)] overflow-hidden flex flex-col items-center justify-center bg-[#09080f] p-4 sm:p-5 ${
                isLandscapePreview
                  ? 'max-w-[600px] h-[380px] sm:h-[430px]'
                  : 'max-w-[360px] h-[590px] sm:h-[630px]'
              } ${!guestConfig.customBgUrl ? guestConfig.bgClass : ''}`}
            >
              {/* Background Media from Guest Download Settings */}
              {guestConfig.customBgType === 'image' && guestConfig.customBgUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={guestConfig.customBgUrl}
                  alt="Guest Screen Background"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : guestConfig.customBgType === 'video' && guestConfig.customBgUrl ? (
                <video
                  key={guestConfig.customBgUrl}
                  src={guestConfig.customBgUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : guestConfig.bgClass === 'bg-black' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activePreviewImg}
                  alt="Ambient Background"
                  className="absolute inset-0 w-full h-full object-cover scale-110 blur-sm brightness-[0.38] transition-all duration-500"
                />
              ) : null}

              {/* Background Dimmer Overlay from Guest Download Settings */}
              <div
                className="absolute inset-0 bg-black pointer-events-none transition-opacity duration-200"
                style={{ opacity: (guestConfig.resultDimmer ?? 60) / 100 }}
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/60 pointer-events-none" />

              {/* Inner Result Box scaled by Result Box Size */}
              <div
                style={{
                  width: `${boxSizePct}%`,
                  height: `${Math.min(boxSizePct, 92)}%`,
                }}
                className="relative z-10 flex flex-col items-center justify-center transition-all duration-300"
              >
                <div className="relative flex-1 w-full rounded-2xl overflow-hidden border border-white/20 shadow-2xl bg-gray-900 flex flex-col justify-between group min-h-0">
                  {/* Main Display Image */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activePreviewImg}
                    alt={activePhoto.title}
                    className="absolute inset-0 w-full h-full object-cover transition-all duration-500"
                  />

                  {/* Processing / Regen Overlay Spinner */}
                  {isRegenerating && (
                    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/75 backdrop-blur-sm">
                      <div className="w-10 h-10 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mb-3" />
                      <span className="font-tech text-xs tracking-widest text-purple-300 animate-pulse">
                        REGENERATING AI...
                      </span>
                    </div>
                  )}

                  {/* Top Row inside Inner Card: Badge & QR Code Button */}
                  <div className="relative z-20 flex items-start justify-between p-3.5">
                    <div className="flex flex-col items-start gap-1">
                      <span
                        className={`px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 font-tech text-[10px] tracking-widest uppercase ${
                          isShowingOriginal ? 'text-amber-300' : 'text-white'
                        }`}
                      >
                        {isShowingOriginal ? 'ORIGINAL PHOTO' : 'AI RESULT'}
                      </span>
                      {guestConfig.showRegenerateBtn &&
                        guestConfig.maxRegenerateCount > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-purple-600/90 text-[10px] font-bold text-white">
                            Regen: {activeRegenCount}/{guestConfig.maxRegenerateCount}
                          </span>
                        )}
                    </div>

                    {guestConfig.showQrCode && (
                      <button
                        type="button"
                        onClick={() => setQrModalOpen(true)}
                        title="Scan QR untuk Unduh Foto"
                        className="w-11 h-11 rounded-xl bg-white hover:bg-gray-100 p-1.5 shadow-lg flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                      >
                        <QrCode className="w-7 h-7 text-black stroke-[2.2]" />
                      </button>
                    )}
                  </div>

                  {/* Inside Action Buttons controlled by Guest Download Settings */}
                  {guestConfig.actionPlacement === 'inside' &&
                    previewActionButtons.length > 0 && (
                      <div
                        className={`z-20 p-3 flex items-center justify-center gap-1.5 ${
                          guestConfig.insidePosition === 'bottom'
                            ? 'relative bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-8 flex-row flex-wrap'
                            : guestConfig.insidePosition === 'top'
                              ? 'absolute inset-x-0 top-0 pt-14 bg-gradient-to-b from-black/85 via-black/45 to-transparent flex-row flex-wrap'
                              : 'absolute inset-y-0 right-0 flex-col bg-gradient-to-l from-black/85 via-black/40 to-transparent'
                        }`}
                      >
                        {renderPreviewButtons()}
                      </div>
                    )}
                </div>

                {/* Below Box Action Buttons controlled by Guest Download Settings */}
                {guestConfig.actionPlacement === 'below' &&
                  previewActionButtons.length > 0 && (
                    <div className="w-full pt-2.5 flex items-center justify-center gap-1.5 flex-wrap shrink-0">
                      {renderPreviewButtons()}
                    </div>
                  )}
              </div>

              {/* Bottom Glowing Kiosk Home Indicator Bar */}
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-28 h-1 rounded-full bg-gradient-to-r from-purple-500 via-pink-500 to-blue-500 opacity-90" />
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: QR CODE POPUP                                                */}
      {/* ===================================================================== */}
      {qrModalOpen && activePhoto && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-xs rounded-2xl bg-[#110f1d] border border-purple-500/40 p-6 text-center shadow-2xl">
            <h3 className="font-tech text-sm font-bold tracking-wider text-white mb-1 uppercase">
              {guestConfig.headerText || 'SCAN TO DOWNLOAD'}
            </h3>
            <p className="text-[11px] text-gray-400 mb-4">
              {guestConfig.subText || 'Arahkan kamera HP Anda ke QR Code di bawah'}
            </p>
            <div className="bg-white p-3 rounded-xl inline-flex items-center justify-center mx-auto mb-4">
              <QrCodeImage value={activeAiUrl} size={156} />
            </div>
            <p className="text-xs font-semibold text-purple-300 mb-4 truncate uppercase">
              {activePhoto.title}
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadPhoto(activePhoto, false)}
                disabled={isDownloading}
                className="w-full py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-xs font-tech font-bold tracking-wider text-white transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{guestConfig.dlPhotoText || 'DOWNLOAD PHOTO'}</span>
              </button>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="w-full py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-tech tracking-wider text-white transition-all cursor-pointer"
              >
                TUTUP
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATION BANNER */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-[130] flex flex-col gap-2 pointer-events-none">
          {toasts.map((toast) => {
            const toneCls =
              toast.type === 'success'
                ? 'border-emerald-500/60 bg-[#0d1f18]/95 text-emerald-100'
                : toast.type === 'print'
                  ? 'border-blue-500/60 bg-[#0e172a]/95 text-blue-100'
                  : 'border-purple-500/60 bg-[#131022]/95 text-purple-100';
            return (
              <div
                key={toast.id}
                className={`px-4 py-3 rounded-xl border ${toneCls} shadow-xl backdrop-blur-md text-xs font-medium flex items-center gap-2.5`}
              >
                <span className="w-2 h-2 rounded-full bg-current animate-ping" />
                <span>{toast.message}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
