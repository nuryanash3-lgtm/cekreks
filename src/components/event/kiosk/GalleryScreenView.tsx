'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Eye,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Share2,
  Trash2,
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
  triggerImageFileDownload,
  type GalleryPhotoItem,
} from '@/lib/booth-composite';
import { executeBoothPrint } from '@/lib/printer-client';
import QrCodeImage from '@/components/event/kiosk/QrCodeImage';

interface GalleryScreenViewProps {
  eventCode: string;
  eventTitle?: string;
  photos: GalleryPhotoItem[];
  isLoading?: boolean;
  saveStatus?: 'idle' | 'saving' | 'saved' | 'error';
  saveError?: string | null;
  onRetrySave?: () => void;
  outputConfig: EventOutputConfig;
  guestConfig?: GuestDownloadConfig;
  printConfig?: PrintSettingsConfig;
  onNewPhoto: () => void;
  onRegeneratePhoto?: (photo: GalleryPhotoItem) => Promise<GalleryPhotoItem | null>;
  onDeletePhoto?: (photo: GalleryPhotoItem) => Promise<boolean>;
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
  saveStatus = 'idle',
  saveError = null,
  onRetrySave,
  outputConfig,
  guestConfig = DEFAULT_GUEST_DOWNLOAD_CONFIG,
  printConfig = DEFAULT_PRINT_SETTINGS_CONFIG,
  onNewPhoto,
  onRegeneratePhoto,
  onDeletePhoto,
  onPreviewOpenChange,
}: GalleryScreenViewProps) {
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [isShowingOriginal, setIsShowingOriginal] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
  const [isVideoGenerated, setIsVideoGenerated] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [regenCountMap, setRegenCountMap] = useState<Record<string, number>>({});
  const [variantIdxMap, setVariantIdxMap] = useState<Record<string, number>>({});
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const deleteConfirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const videoGenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const clearPreviewTimers = useCallback(() => {
    if (deleteConfirmTimerRef.current) {
      clearTimeout(deleteConfirmTimerRef.current);
      deleteConfirmTimerRef.current = null;
    }
    if (videoGenTimerRef.current) {
      clearTimeout(videoGenTimerRef.current);
      videoGenTimerRef.current = null;
    }
  }, []);

  const openPreviewModal = (photo: GalleryPhotoItem) => {
    clearPreviewTimers();
    setActivePhotoId(photo.id);
    setIsShowingOriginal(false);
    setIsVideoGenerated(false);
    setIsGeneratingVideo(false);
    setIsConfirmingDelete(false);
    setQrModalOpen(false);
    onPreviewOpenChange?.(true);
  };

  const closePreviewModal = useCallback(() => {
    clearPreviewTimers();
    setActivePhotoId(null);
    setIsShowingOriginal(false);
    setIsVideoGenerated(false);
    setIsGeneratingVideo(false);
    setIsConfirmingDelete(false);
    setQrModalOpen(false);
    onPreviewOpenChange?.(false);
  }, [clearPreviewTimers, onPreviewOpenChange]);

  useEffect(() => {
    return () => {
      clearPreviewTimers();
      onPreviewOpenChange?.(false);
    };
  }, [clearPreviewTimers, onPreviewOpenChange]);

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

      const result = await executeBoothPrint({
        eventCode,
        eventTitle,
        imageDataUrl: printableUrl,
        printConfig,
        copies: 1,
      });

      showToast(result.message, result.ok ? 'success' : 'info');
    } catch {
      showToast('Gagal mencetak foto.', 'info');
    } finally {
      setIsPrinting(false);
    }
  };

  const handleSetOriginalMode = (showOriginal: boolean) => {
    if (!activePhoto || isShowingOriginal === showOriginal) return;
    if (showOriginal && !activePhoto.originalImage) {
      showToast('Foto original tidak tersedia untuk sesi ini.', 'info');
      return;
    }
    setIsShowingOriginal(showOriginal);
    showToast(
      showOriginal ? 'Menampilkan Foto Asli (ORIGINAL)' : 'Menampilkan Hasil AI (RESULT)',
      'info'
    );
  };

  const handlePreviewShare = async () => {
    if (!activePhoto) return;
    const rawUrl = getActiveAiImage(activePhoto);
    const shareUrl =
      typeof window !== 'undefined'
        ? new URL(rawUrl, window.location.origin).href
        : rawUrl;

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else if (typeof document !== 'undefined') {
        const tempInput = document.createElement('input');
        tempInput.value = shareUrl;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
      }
      showToast(
        `Link foto "${activePhoto.title}" berhasil disalin ke clipboard!`,
        'success'
      );
    } catch {
      showToast('Gagal menyalin link foto.', 'info');
    }
  };

  const handlePreviewDelete = async () => {
    if (!activePhoto || isDeleting) return;
    if (!isConfirmingDelete) {
      setIsConfirmingDelete(true);
      showToast('Klik ikon sampah sekali lagi untuk menghapus foto ini', 'info');
      if (deleteConfirmTimerRef.current) {
        clearTimeout(deleteConfirmTimerRef.current);
      }
      deleteConfirmTimerRef.current = setTimeout(() => {
        setIsConfirmingDelete(false);
        deleteConfirmTimerRef.current = null;
      }, 3000);
      return;
    }

    if (deleteConfirmTimerRef.current) {
      clearTimeout(deleteConfirmTimerRef.current);
      deleteConfirmTimerRef.current = null;
    }
    setIsConfirmingDelete(false);
    setIsDeleting(true);

    try {
      const deletedTitle = activePhoto.title;
      const ok = onDeletePhoto ? await onDeletePhoto(activePhoto) : true;
      if (!ok) {
        showToast('Gagal menghapus foto dari galeri.', 'info');
        return;
      }
      closePreviewModal();
      showToast(
        `Foto "${deletedTitle}" berhasil dihapus dari galeri & storage`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menghapus foto dari galeri.',
        'info'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handlePreviewVideo = () => {
    if (!activePhoto || isGeneratingVideo) return;
    setIsGeneratingVideo(true);
    if (videoGenTimerRef.current) {
      clearTimeout(videoGenTimerRef.current);
    }
    videoGenTimerRef.current = setTimeout(() => {
      setIsGeneratingVideo(false);
      setIsVideoGenerated(true);
      videoGenTimerRef.current = null;
      showToast('AI Video berhasil dibuat dan siap diunduh!', 'success');
    }, 1500);
  };

  const activeAiUrl = activePhoto ? getActiveAiImage(activePhoto) : '';
  const activePreviewImg = activePhoto
    ? isShowingOriginal && activePhoto.originalImage
      ? activePhoto.originalImage
      : activeAiUrl
    : '';
  const activeRegenCount = activePhoto ? (regenCountMap[activePhoto.id] ?? 0) : 0;
  const activeFormattedDate = activePhoto
    ? (() => {
        const parsed = new Date(activePhoto.createdAt);
        return Number.isNaN(parsed.getTime())
          ? activePhoto.timestamp
          : parsed.toLocaleString('en-US');
      })()
    : '';
  const qrShareValue =
    typeof window !== 'undefined' && activeAiUrl && !activeAiUrl.startsWith('data:')
      ? new URL(activeAiUrl, window.location.origin).href
      : activeAiUrl;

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

      {saveStatus === 'saving' && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-purple-950/75 border border-purple-500/40 text-xs font-tech tracking-wider text-purple-200 flex items-center gap-2.5 uppercase">
          <Loader2 className="w-4 h-4 animate-spin text-purple-300 shrink-0" />
          <span>Menyimpan foto terbaru ke galeri...</span>
        </div>
      )}

      {saveStatus === 'error' && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-red-950/80 border border-red-500/50 text-xs text-red-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span className="break-words">
              {saveError || 'Gagal menyimpan foto terbaru ke galeri.'}
            </span>
          </div>
          {onRetrySave && (
            <button
              type="button"
              onClick={onRetrySave}
              className="px-3 py-1 rounded-lg bg-red-500/25 hover:bg-red-500/40 border border-red-400/40 text-[11px] font-tech font-bold uppercase tracking-wider text-red-100 cursor-pointer transition"
            >
              Simpan Ulang
            </button>
          )}
        </div>
      )}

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
      {/* MODAL 1: FULL-SCREEN INTERACTIVE PREVIEW (Triggered by Eye Icon)      */}
      {/* ===================================================================== */}
      {activePhoto && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-md p-2 sm:p-4 transition-opacity duration-200">
          {/* Outer Full Dark Container */}
          <div className="relative w-full h-full rounded-2xl border border-white/10 bg-[#050507] overflow-hidden flex flex-col justify-between shadow-2xl">
            {/* Top Row: Timestamp (Top Left) & Close Button (Top Right) */}
            <div className="relative z-30 flex items-center justify-between px-5 sm:px-7 pt-5">
              <span className="font-mono text-xs sm:text-[13px] tracking-wider text-gray-400">
                {activeFormattedDate}
              </span>

              <button
                type="button"
                onClick={closePreviewModal}
                title="Tutup Preview"
                aria-label="Tutup Preview"
                className="w-10 h-10 rounded-full bg-white/[0.04] hover:bg-white/15 border border-white/15 text-gray-200 hover:text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Center Full Height Photo Area */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
                {/* Main Image Preview */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activePreviewImg}
                  alt={activePhoto.title}
                  className={`w-full h-full object-contain transition-all duration-500 ${
                    isVideoGenerated ? 'scale-105' : ''
                  }`}
                />

                {/* Simulated AI Video Motion Badge when Video Generated */}
                {isVideoGenerated && (
                  <div className="absolute top-16 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-indigo-600/85 backdrop-blur-md border border-indigo-400/50 text-[10px] font-tech tracking-widest text-white flex items-center gap-1.5 shadow-lg">
                    <span className="w-2 h-2 rounded-full bg-red-400 animate-ping" />
                    <span>AI MOTION VIDEO ACTIVE</span>
                  </div>
                )}

                {/* Processing Overlay Spinner (Regenerate / Generate Video) */}
                {(isRegenerating || isGeneratingVideo) && (
                  <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/75 backdrop-blur-sm">
                    <div className="w-11 h-11 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mb-3" />
                    <span className="font-tech text-xs tracking-widest text-purple-300 animate-pulse uppercase">
                      {isGeneratingVideo
                        ? 'GENERATING AI MOTION VIDEO...'
                        : 'REGENERATING AI...'}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Gradient Overlay & Full Action Toolbar */}
            <div className="relative z-30 w-full bg-gradient-to-t from-black via-black/85 to-transparent pt-12 pb-5 px-3 sm:px-6">
              <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
                {/* 1. DELETE BUTTON (Red Icon Box) */}
                <button
                  type="button"
                  onClick={() => void handlePreviewDelete()}
                  disabled={isDeleting}
                  title="Hapus Foto dari Galeri"
                  aria-label="Hapus Foto dari Galeri"
                  className={`h-11 w-12 rounded-xl border flex items-center justify-center transition-all active:scale-95 cursor-pointer disabled:opacity-60 ${
                    isConfirmingDelete
                      ? 'bg-red-600 border-red-400 text-white'
                      : 'bg-[#1a0b0e] hover:bg-red-950/90 border-red-900/50 hover:border-red-500/70 text-red-400 hover:text-red-300'
                  }`}
                >
                  {isDeleting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </button>

                {/* 2. QR CODE BUTTON */}
                {guestConfig.showQrCode && (
                  <button
                    type="button"
                    onClick={() => setQrModalOpen(true)}
                    className="h-11 px-4 sm:px-5 rounded-xl bg-[#141417] hover:bg-[#1e1e24] border border-white/15 text-white font-tech text-[11px] font-semibold tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
                  >
                    <QrCode className="w-4 h-4 text-gray-300" />
                    <span>QR CODE</span>
                  </button>
                )}

                {/* 3. REGENERATE BUTTON (Warm Amber/Brown Tint) */}
                {guestConfig.showRegenerateBtn && (
                  <button
                    type="button"
                    onClick={() => void handlePreviewRegen()}
                    disabled={isRegenerating}
                    className="h-11 px-4 sm:px-5 rounded-xl bg-[#261409] hover:bg-[#381d0d] border border-amber-700/40 hover:border-amber-500/60 text-amber-100 font-tech text-[11px] font-semibold tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer disabled:opacity-60"
                  >
                    <RotateCcw
                      className={`w-4 h-4 text-amber-400 ${
                        isRegenerating ? 'animate-spin' : ''
                      }`}
                    />
                    <span>
                      {isRegenerating
                        ? 'REGENERATING...'
                        : guestConfig.maxRegenerateCount > 0
                          ? `REGENERATE (${activeRegenCount}/${guestConfig.maxRegenerateCount})`
                          : 'REGENERATE'}
                    </span>
                  </button>
                )}

                {/* 4. SHARE BUTTON (Dark Teal Tint) */}
                {guestConfig.showShareBtn && (
                  <button
                    type="button"
                    onClick={() => void handlePreviewShare()}
                    className="h-11 px-4 sm:px-5 rounded-xl bg-[#071f26] hover:bg-[#0b2f3a] border border-cyan-700/40 hover:border-cyan-500/60 text-cyan-100 font-tech text-[11px] font-semibold tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-cyan-400" />
                    <span>SHARE</span>
                  </button>
                )}

                {/* 5. PRINT BUTTON (Bright Royal Blue) */}
                {printConfig.enablePrinting &&
                  printConfig.showButton &&
                  guestConfig.showPrintBtn && (
                  <button
                    type="button"
                    onClick={() => void handlePreviewPrint()}
                    disabled={isPrinting}
                    className="h-11 px-5 sm:px-6 rounded-xl bg-[#1877f2] hover:bg-[#2884fa] text-white font-tech text-[11px] font-bold tracking-wider shadow-[0_0_20px_rgba(24,119,242,0.4)] flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer disabled:opacity-60"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{isPrinting ? 'PRINTING...' : 'PRINT'}</span>
                  </button>
                )}

                {/* 6. RESULT / ORIGINAL SEGMENTED TOGGLE */}
                {guestConfig.showOriginalBtn && (
                  <div className="h-11 p-1 rounded-xl bg-[#111115] border border-white/15 flex items-center">
                    <button
                      type="button"
                      onClick={() => handleSetOriginalMode(false)}
                      className={`h-full px-4 rounded-lg font-tech text-[11px] tracking-wider transition-all cursor-pointer ${
                        !isShowingOriginal
                          ? 'bg-purple-600 text-white font-bold'
                          : 'text-gray-400 hover:text-white font-semibold'
                      }`}
                    >
                      RESULT
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetOriginalMode(true)}
                      className={`h-full px-4 rounded-lg font-tech text-[11px] tracking-wider transition-all cursor-pointer ${
                        isShowingOriginal
                          ? 'bg-purple-600 text-white font-bold'
                          : 'text-gray-400 hover:text-white font-semibold'
                      }`}
                    >
                      ORIGINAL
                    </button>
                  </div>
                )}

                {/* 7. GENERATE VIDEO BUTTON (Dark Navy/Indigo) */}
                {guestConfig.showVideoBtn && (
                  <button
                    type="button"
                    onClick={handlePreviewVideo}
                    disabled={isGeneratingVideo}
                    className="h-11 px-4 sm:px-5 rounded-xl bg-[#0c1226] hover:bg-[#141e3d] border border-indigo-500/30 hover:border-indigo-400/60 text-indigo-200 font-tech text-[11px] font-semibold tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer disabled:opacity-60"
                  >
                    <Video className="w-4 h-4 text-indigo-400" />
                    <span>
                      {isGeneratingVideo ? 'GENERATING...' : 'GENERATE VIDEO'}
                    </span>
                  </button>
                )}

                {/* Optional Download Button if enabled in Guest Download Settings */}
                {guestConfig.showDownloadBtn && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadPhoto(activePhoto, isShowingOriginal)}
                    disabled={isDownloading}
                    className="h-11 px-4 sm:px-5 rounded-xl bg-[#07261a] hover:bg-[#0b3826] border border-emerald-700/40 hover:border-emerald-500/60 text-emerald-100 font-tech text-[11px] font-semibold tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer disabled:opacity-60"
                  >
                    <Download className="w-4 h-4 text-emerald-400" />
                    <span>{isDownloading ? 'SAVING...' : 'DOWNLOAD'}</span>
                  </button>
                )}
              </div>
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
              <QrCodeImage value={qrShareValue} size={156} />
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
