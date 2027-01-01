'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  GripVertical,
  Info,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { uploadAdminConceptImageToR2 } from '@/lib/client-media-upload';
import { requestOptimizeConceptPrompt } from '@/lib/concept-prompt-client';
import type {
  MasterConceptRecord,
  MasterConceptsApiResponse,
} from '@/lib/event-settings-types';

const DEFAULT_NEW_THUMBNAIL =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=500&q=80';

const ALLOWED_UPLOAD_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

export default function AdminMasterConceptsPage() {
  const router = useRouter();

  const [concepts, setConcepts] = useState<MasterConceptRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingAll, setIsSavingAll] = useState(false);

  // Create / Edit modal state
  const [isConceptModalOpen, setIsConceptModalOpen] = useState(false);
  const [editingConceptId, setEditingConceptId] = useState<string | null>(null);
  const [conceptName, setConceptName] = useState('NEW CONCEPT');
  const [conceptTag, setConceptTag] = useState('GLOBAL PRE-READY');
  const [thumbnailUrl, setThumbnailUrl] = useState(DEFAULT_NEW_THUMBNAIL);
  const [referenceImages, setReferenceImages] = useState<string[]>([]);
  const [promptText, setPromptText] = useState('');
  const [modelOverride, setModelOverride] = useState('default');
  const [isSavingModal, setIsSavingModal] = useState(false);
  const [isUploadingThumb, setIsUploadingThumb] = useState(false);
  const [uploadingRefSlot, setUploadingRefSlot] = useState<number | null>(null);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [isPromptHighlighted, setIsPromptHighlighted] = useState(false);

  // Delete confirmation modal state
  const [pendingDelete, setPendingDelete] = useState<MasterConceptRecord | null>(
    null
  );
  const [isDeleting, setIsDeleting] = useState(false);

  // Drag & drop state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastCounterRef = useRef(0);

  // File input & prompt refs
  const thumbnailInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);
  const activeRefSlotRef = useRef<number | null>(null);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      toastCounterRef.current += 1;
      const id = toastCounterRef.current;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    async function fetchInitial() {
      try {
        const res = await fetch('/api/admin/concepts', { cache: 'no-store' });
        const data = (await res.json().catch(() => null)) as
          | MasterConceptsApiResponse
          | null;
        if (cancelled) return;
        if (!res.ok || !data?.ok || !Array.isArray(data.concepts)) {
          showToast(data?.error || 'Gagal memuat Master Concept AI.', 'error');
          return;
        }
        setConcepts(data.concepts);
      } catch {
        if (!cancelled) {
          showToast('Terjadi kesalahan jaringan saat memuat konsep.', 'error');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void fetchInitial();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  const persistAllConcepts = useCallback(
    async (items: MasterConceptRecord[], successMessage?: string) => {
      setIsSavingAll(true);
      try {
        const res = await fetch('/api/admin/concepts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            concepts: items.map((item, idx) => ({
              id: item.id,
              title: item.title,
              subtitle: item.subtitle,
              tag: item.tag,
              thumbnailUrl: item.thumbnailUrl,
              referenceImages: item.referenceImages,
              prompt: item.prompt,
              modelOverride: item.modelOverride,
              isActive: item.isActive,
              sortOrder: idx,
            })),
          }),
        });
        const data = (await res.json().catch(() => null)) as
          | MasterConceptsApiResponse
          | null;

        if (!res.ok || !data?.ok || !Array.isArray(data.concepts)) {
          showToast(
            data?.error || 'Gagal menyimpan Master Concept ke server.',
            'error'
          );
          return false;
        }

        setConcepts(data.concepts);
        if (successMessage) {
          showToast(successMessage, 'success');
        }
        return true;
      } catch {
        showToast('Gagal terhubung ke server saat menyimpan.', 'error');
        return false;
      } finally {
        setIsSavingAll(false);
      }
    },
    [showToast]
  );

  const openCreateModal = () => {
    setEditingConceptId(null);
    setConceptName('NEW CONCEPT');
    setConceptTag('GLOBAL PRE-READY');
    setThumbnailUrl(DEFAULT_NEW_THUMBNAIL);
    setReferenceImages([]);
    setPromptText('');
    setModelOverride('default');
    setIsConceptModalOpen(true);
  };

  const openEditModal = (concept: MasterConceptRecord) => {
    setEditingConceptId(concept.id);
    setConceptName(concept.title);
    setConceptTag(concept.tag || 'GLOBAL PRE-READY');
    setThumbnailUrl(concept.thumbnailUrl);
    setReferenceImages(
      Array.isArray(concept.referenceImages) ? [...concept.referenceImages] : []
    );
    setPromptText(concept.prompt || '');
    setModelOverride(concept.modelOverride || 'default');
    setIsConceptModalOpen(true);
  };

  const validateImageFile = (file: File): string | null => {
    if (!ALLOWED_UPLOAD_MIMES.has(file.type.toLowerCase())) {
      return 'Format gambar harus PNG, JPG/JPEG, atau WEBP.';
    }
    if (file.size > 2 * 1024 * 1024) {
      return 'Ukuran maksimal gambar adalah 2MB.';
    }
    return null;
  };

  const runPromptOptimization = async (options?: {
    nextThumbnailUrl?: string;
    nextReferenceImages?: string[];
    currentPromptOverride?: string;
    autoTriggered?: boolean;
  }) => {
    if (isOptimizing) return;
    setIsOptimizing(true);
    try {
      const result = await requestOptimizeConceptPrompt({
        conceptName: conceptName.trim() || 'AI Portrait Concept',
        thumbnailUrl: options?.nextThumbnailUrl ?? thumbnailUrl,
        referenceImages: options?.nextReferenceImages ?? referenceImages,
        currentPrompt: options?.currentPromptOverride ?? promptText,
      });

      if (result.prompt) {
        setPromptText(result.prompt);
        setIsPromptHighlighted(true);
        setTimeout(() => setIsPromptHighlighted(false), 1200);
        showToast(
          options?.autoTriggered
            ? 'Prompt instruksi otomatis diisi dari analisis gambar konsep!'
            : 'Prompt berhasil dianalisis & dioptimalkan dengan Gemini AI!',
          'success'
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Gagal mengoptimalkan prompt dengan Gemini AI.',
        'error'
      );
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleThumbnailChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const errMsg = validateImageFile(file);
    if (errMsg) {
      showToast(errMsg, 'error');
      return;
    }

    setIsUploadingThumb(true);
    try {
      const uploaded = await uploadAdminConceptImageToR2({
        file,
        fileName: file.name,
        mimeType: file.type,
      });
      if (uploaded.media?.url) {
        const nextUrl = uploaded.media.url;
        setThumbnailUrl(nextUrl);
        showToast('Thumbnail berhasil diunggah ke Cloudflare R2!', 'success');
        if (!promptText.trim()) {
          void runPromptOptimization({
            nextThumbnailUrl: nextUrl,
            autoTriggered: true,
          });
        }
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengunggah thumbnail.',
        'error'
      );
    } finally {
      setIsUploadingThumb(false);
    }
  };

  const triggerRefUpload = (slotIndex: number) => {
    if (uploadingRefSlot !== null) return;
    activeRefSlotRef.current = slotIndex;
    refInputRef.current?.click();
  };

  const handleReferenceChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const slotIndex = activeRefSlotRef.current;
    if (!file || slotIndex === null) return;

    const errMsg = validateImageFile(file);
    if (errMsg) {
      showToast(errMsg, 'error');
      return;
    }

    setUploadingRefSlot(slotIndex);
    try {
      const uploaded = await uploadAdminConceptImageToR2({
        file,
        fileName: file.name,
        mimeType: file.type,
      });
      if (uploaded.media?.url) {
        const nextRefs = [...referenceImages];
        nextRefs[slotIndex] = uploaded.media.url;
        const normalizedRefs = nextRefs.filter(Boolean).slice(0, 4);
        setReferenceImages(normalizedRefs);
        showToast(`Referensi ${slotIndex + 1} ditambahkan`, 'success');
        if (!promptText.trim()) {
          void runPromptOptimization({
            nextReferenceImages: normalizedRefs,
            autoTriggered: true,
          });
        }
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengunggah referensi.',
        'error'
      );
    } finally {
      setUploadingRefSlot(null);
      activeRefSlotRef.current = null;
    }
  };

  const removeReference = (index: number) => {
    setReferenceImages((prev) => prev.filter((_, i) => i !== index));
    showToast('Gambar referensi dihapus', 'info');
  };

  const focusPromptEditor = () => {
    promptTextareaRef.current?.focus();
    setIsPromptHighlighted(true);
    setTimeout(() => setIsPromptHighlighted(false), 1000);
    showToast('Mode edit prompt aktif', 'info');
  };

  const optimizePrompt = () => {
    void runPromptOptimization();
  };

  const handleSaveConceptModal = async () => {
    const cleanName = conceptName.trim().toUpperCase();
    if (!cleanName) {
      showToast('Nama konsep tidak boleh kosong!', 'error');
      return;
    }

    setIsSavingModal(true);
    try {
      if (editingConceptId) {
        const res = await fetch('/api/admin/concepts', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editingConceptId,
            title: cleanName,
            tag: conceptTag.trim() || 'GLOBAL PRE-READY',
            thumbnailUrl,
            referenceImages,
            prompt: promptText.trim(),
            modelOverride,
          }),
        });
        const data = (await res.json().catch(() => null)) as
          | MasterConceptsApiResponse
          | null;

        if (!res.ok || !data?.ok || !data.concept) {
          showToast(data?.error || 'Gagal memperbarui konsep.', 'error');
          return;
        }

        setConcepts((prev) =>
          prev.map((item) =>
            item.id === editingConceptId ? data.concept! : item
          )
        );
        showToast(`Konsep "${cleanName}" berhasil diperbarui!`, 'success');
      } else {
        const res = await fetch('/api/admin/concepts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: cleanName,
            subtitle: 'TEMPLATE CONCEPT',
            tag: conceptTag.trim() || 'GLOBAL PRE-READY',
            thumbnailUrl,
            referenceImages,
            prompt: promptText.trim(),
            modelOverride,
            isActive: true,
          }),
        });
        const data = (await res.json().catch(() => null)) as
          | MasterConceptsApiResponse
          | null;

        if (!res.ok || !data?.ok || !data.concept) {
          showToast(data?.error || 'Gagal menambahkan konsep baru.', 'error');
          return;
        }

        setConcepts((prev) => [...prev, data.concept!]);
        showToast(
          `Konsep baru "${data.concept.title}" berhasil ditambahkan!`,
          'success'
        );
      }

      setIsConceptModalOpen(false);
    } catch {
      showToast('Terjadi kesalahan jaringan saat menyimpan konsep.', 'error');
    } finally {
      setIsSavingModal(false);
    }
  };

  const confirmDeleteConcept = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setIsDeleting(true);
    try {
      const res = await fetch(
        `/api/admin/concepts?id=${encodeURIComponent(target.id)}`,
        { method: 'DELETE' }
      );
      const data = (await res.json().catch(() => null)) as
        | MasterConceptsApiResponse
        | null;

      if (!res.ok || !data?.ok) {
        showToast(data?.error || 'Gagal menghapus konsep.', 'error');
        return;
      }

      setConcepts((prev) => prev.filter((item) => item.id !== target.id));
      setPendingDelete(null);
      showToast(`Konsep "${target.title}" telah dihapus.`, 'info');
    } catch {
      showToast('Gagal terhubung ke server saat menghapus.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDragStart = (index: number, e: React.DragEvent<HTMLDivElement>) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (targetIndex: number, e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex) return;

    const updated = [...concepts];
    const [moved] = updated.splice(draggedIndex, 1);
    updated.splice(targetIndex, 0, moved);
    setConcepts(updated);
    setDraggedIndex(null);
    void persistAllConcepts(updated, 'Urutan konsep berhasil diperbarui');
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  const refSlotsCount = Math.max(1, referenceImages.length);

  return (
    <div className="relative min-h-[calc(100vh-5rem)] text-gray-100">
      {/* Ambient purple glow */}
      <div className="pointer-events-none fixed top-0 right-0 w-[500px] h-[300px] bg-purple-900/15 blur-[120px] rounded-full" />

      {/* Header */}
      <header className="pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-white">
            Setting Master Concept
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">
            Buat konsep AI untuk di rekap dan dijadikan master pada pengguna Webapp Booth AI
          </p>
        </div>

        <div className="flex items-center gap-3 self-end sm:self-center">
          <button
            type="button"
            disabled={isSavingAll || isLoading}
            onClick={() =>
              void persistAllConcepts(
                concepts,
                `Berhasil menyimpan ${concepts.length} Master Concept ke sistem!`
              )
            }
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#9333ea] to-[#7c3aed] hover:from-[#a855f7] hover:to-[#8b5cf6] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold shadow-[0_0_25px_-5px_rgba(147,51,234,0.5)] active:scale-95 transition-all cursor-pointer"
          >
            {isSavingAll ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={() => router.push('/admin')}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#181722] hover:bg-[#232131] border border-white/10 text-gray-200 text-xs sm:text-sm font-medium active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        </div>
      </header>

      {/* Content Grid */}
      <section className="py-2 relative z-10">
        {isLoading ? (
          <div className="flex items-center gap-3 text-sm text-purple-300 py-12">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Memuat Master Concept AI...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-5">
            {/* Create Concept Dashed Card */}
            <button
              type="button"
              onClick={openCreateModal}
              className="aspect-[3/4.1] rounded-2xl border-2 border-dashed border-purple-600/50 hover:border-purple-400 bg-[#12091f]/60 hover:bg-purple-900/20 hover:shadow-[0_0_25px_rgba(147,51,234,0.2)] flex flex-col items-center justify-center gap-2 transition-all duration-300 group active:scale-[0.98] cursor-pointer"
            >
              <div className="w-11 h-11 rounded-full bg-purple-600/25 border border-purple-500/40 flex items-center justify-center text-purple-300 group-hover:scale-110 group-hover:bg-purple-600 group-hover:text-white transition-all shadow-lg">
                <Plus className="w-5 h-5" />
              </div>
              <div className="text-center mt-1">
                <div className="text-sm font-bold text-purple-400 group-hover:text-purple-300 transition-colors">
                  Create Concept
                </div>
                <div className="text-[10px] text-gray-500 mt-0.5">
                  Choose method
                </div>
              </div>
            </button>

            {concepts.map((concept, index) => (
              <div
                key={concept.id}
                draggable
                onDragStart={(e) => handleDragStart(index, e)}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(index, e)}
                onDragEnd={handleDragEnd}
                onClick={() => openEditModal(concept)}
                className={`group relative aspect-[3/4.1] rounded-2xl overflow-hidden bg-[#12111a] border transition-all duration-300 shadow-lg cursor-pointer select-none ${
                  draggedIndex === index
                    ? 'opacity-45 scale-[0.98] border-2 border-dashed border-purple-500'
                    : 'border-white/10 hover:border-purple-500/50'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={concept.thumbnailUrl}
                  alt={concept.title}
                  onError={(e) => {
                    e.currentTarget.src =
                      'https://placehold.co/400x550/1e1b2e/9333ea?text=CONCEPT';
                  }}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />

                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(to top, rgba(6, 5, 11, 0.95) 0%, rgba(6, 5, 11, 0.4) 45%, rgba(6, 5, 11, 0.1) 100%)',
                  }}
                />

                {/* Top Left Drag Handle */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    showToast(
                      'Tahan dan geser kartu untuk mengubah urutan',
                      'info'
                    );
                  }}
                  title="Geser Urutan"
                  className="absolute top-3 left-3 w-7 h-7 rounded-lg bg-black/50 backdrop-blur-md border border-white/15 flex items-center justify-center text-gray-200 hover:bg-purple-600/80 transition-colors cursor-grab active:cursor-grabbing"
                >
                  <GripVertical className="w-4 h-4" />
                </button>

                {/* Top Right Delete Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPendingDelete(concept);
                  }}
                  title="Hapus Concept"
                  className="absolute top-3 right-3 w-7 h-7 rounded-lg bg-black/50 backdrop-blur-md border border-white/15 flex items-center justify-center text-gray-200 hover:bg-red-600 hover:border-red-400 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>

                {/* Bottom Text Info */}
                <div className="absolute bottom-4 left-4 right-4">
                  <h3 className="text-sm font-extrabold tracking-wide text-white uppercase leading-snug drop-shadow line-clamp-2">
                    {concept.title}
                  </h3>
                  <p className="text-[10px] font-medium tracking-wider text-gray-400 uppercase mt-0.5">
                    {concept.subtitle || 'TEMPLATE CONCEPT'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* MODAL: CREATE / EDIT CONCEPT */}
      {isConceptModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-[600px] max-h-[92vh] overflow-y-auto bg-[#16141f] border border-purple-500/40 rounded-3xl shadow-[0_0_50px_-10px_rgba(147,51,234,0.25)] relative">
            {/* Modal Header */}
            <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-white/5">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-pink-500 to-purple-500 shadow-[0_0_10px_#ec4899]" />
                <h2 className="text-sm sm:text-base font-bold tracking-wider text-white uppercase">
                  {editingConceptId ? 'EDIT CONCEPT' : 'CREATE CONCEPT'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsConceptModalOpen(false)}
                title="Tutup"
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6">
              {/* Concept Name */}
              <div>
                <label
                  htmlFor="concept-name-input"
                  className="block text-[11px] font-bold tracking-wider text-purple-400 uppercase mb-2"
                >
                  CONCEPT NAME
                </label>
                <input
                  id="concept-name-input"
                  type="text"
                  value={conceptName}
                  onChange={(e) => setConceptName(e.target.value)}
                  placeholder="NEW CONCEPT"
                  className="w-full px-4 py-3 rounded-xl bg-[#1d1c26] border border-white/10 focus:border-purple-500 focus:outline-none text-sm font-semibold text-white placeholder-gray-500 uppercase tracking-wide transition-colors"
                />
              </div>

              {/* Thumbnail & References Row */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
                {/* THUMBNAIL */}
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-bold tracking-wider text-purple-400 uppercase mb-2">
                    THUMBNAIL
                  </label>
                  <div
                    onClick={() =>
                      !isUploadingThumb && thumbnailInputRef.current?.click()
                    }
                    className="relative group w-full aspect-square rounded-2xl overflow-hidden bg-[#1d1c26] border border-white/10 cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbnailUrl}
                      alt="Thumbnail Preview"
                      onError={(e) => {
                        e.currentTarget.src =
                          'https://placehold.co/400x400/2a1b4e/ffffff?text=THUMBNAIL';
                      }}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div
                      className={`absolute inset-0 bg-black/55 transition-opacity flex flex-col items-center justify-center gap-1.5 text-white ${
                        isUploadingThumb
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {isUploadingThumb ? (
                        <Loader2 className="w-6 h-6 animate-spin text-purple-300" />
                      ) : (
                        <>
                          <Camera className="w-6 h-6 text-purple-300" />
                          <span className="text-[11px] font-semibold uppercase tracking-wider">
                            Ganti Foto
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <input
                    ref={thumbnailInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleThumbnailChange}
                  />
                </div>

                {/* REFERENCES (OPTIONAL) */}
                <div className="sm:col-span-7 flex flex-col">
                  <label className="block text-[11px] font-bold tracking-wider text-purple-400 uppercase mb-1">
                    REFERENCES (OPTIONAL)
                  </label>
                  <p className="text-[11px] text-gray-400 leading-relaxed mb-3">
                    You can upload clothes, backgrounds, products, etc., and say
                    what you want to create, then click optimize.
                  </p>

                  <div className="flex flex-wrap gap-2.5">
                    {Array.from({ length: refSlotsCount }).map((_, idx) => {
                      const imgUrl = referenceImages[idx];
                      const isSlotUploading = uploadingRefSlot === idx;
                      return (
                        <div
                          key={idx}
                          onClick={() => triggerRefUpload(idx)}
                          className="relative w-16 h-24 rounded-xl bg-[#1d1c26] border border-white/10 hover:border-purple-500/50 flex flex-col items-center justify-center overflow-hidden cursor-pointer transition-colors group"
                        >
                          {isSlotUploading ? (
                            <Loader2 className="w-4 h-4 animate-spin text-purple-300" />
                          ) : imgUrl ? (
                            <>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={imgUrl}
                                alt={`REF ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute top-1 left-1 text-[8px] font-bold bg-black/60 text-white px-1 rounded">
                                REF {idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeReference(idx);
                                }}
                                className="absolute top-1 right-1 w-4 h-4 rounded-full bg-red-600/90 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <span className="absolute top-1.5 left-1.5 text-[8px] font-semibold text-gray-500">
                                REF {idx + 1}
                              </span>
                              <span className="text-[9px] font-bold text-gray-400 group-hover:text-purple-300 tracking-wider mt-2">
                                UPLOAD
                              </span>
                            </>
                          )}
                        </div>
                      );
                    })}

                    {referenceImages.length < 4 && (
                      <button
                        type="button"
                        onClick={() =>
                          triggerRefUpload(
                            referenceImages.length === 0
                              ? 0
                              : referenceImages.length
                          )
                        }
                        className="w-16 h-24 rounded-xl border border-dashed border-white/15 hover:border-purple-500/60 bg-[#1d1c26]/60 hover:bg-purple-900/15 flex items-center justify-center text-gray-400 hover:text-purple-300 transition-all cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <input
                    ref={refInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleReferenceChange}
                  />
                </div>
              </div>

              {/* Prompt Instructions */}
              <div>
                <label
                  htmlFor="prompt-input"
                  className="block text-[11px] font-bold tracking-wider text-purple-400 uppercase mb-2"
                >
                  PROMPT INSTRUCTIONS
                </label>
                <textarea
                  ref={promptTextareaRef}
                  id="prompt-input"
                  rows={10}
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  placeholder="Unggah thumbnail/referensi agar terisi otomatis, atau tulis catatan lalu klik OPTIMIZE..."
                  className={`w-full px-4 py-3 rounded-xl bg-[#1d1c26] border border-white/10 focus:border-purple-500 focus:outline-none text-xs sm:text-sm text-gray-200 placeholder-gray-500 leading-relaxed resize-y transition-colors ${
                    isPromptHighlighted ? 'ring-2 ring-purple-500/50' : ''
                  }`}
                />

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={focusPromptEditor}
                    className="px-3.5 py-1.5 rounded-lg bg-[#1d1c26] hover:bg-[#272536] border border-white/10 text-[10px] font-bold tracking-wider text-gray-300 uppercase transition-colors cursor-pointer"
                  >
                    EDIT THIS PROMPT CONCEPT
                  </button>

                  <button
                    type="button"
                    disabled={isOptimizing}
                    onClick={optimizePrompt}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1d1c26] hover:bg-purple-900/40 border border-purple-500/30 text-[10px] font-bold tracking-wider text-purple-300 uppercase transition-all active:scale-95 cursor-pointer disabled:opacity-60"
                  >
                    {isOptimizing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>OPTIMIZING...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                        <span>OPTIMIZE</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* AI Model Override */}
              <div>
                <label
                  htmlFor="ai-model-select"
                  className="block text-[11px] font-bold tracking-wider text-purple-400 uppercase mb-2"
                >
                  AI MODEL OVERRIDE
                </label>
                <div className="relative">
                  <select
                    id="ai-model-select"
                    value={modelOverride}
                    onChange={(e) => setModelOverride(e.target.value)}
                    className="w-full appearance-none px-4 py-3 rounded-xl bg-[#1d1c26] border border-white/10 focus:border-purple-500 focus:outline-none text-xs sm:text-sm font-medium text-white cursor-pointer transition-colors"
                  >
                    <option value="default">
                      Default (Matches Main App Settings)
                    </option>
                    <option value="flux-pro">
                      FLUX.1 Pro (Photorealistic Booth)
                    </option>
                    <option value="sdxl-turbo">
                      SDXL Turbo (Fast Generation)
                    </option>
                    <option value="nano-banana">
                      Gemini Nano Banana (Stylized Art)
                    </option>
                    <option value="midjourney-v6">
                      Cekreks Portrait Engine v2.5
                    </option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-gray-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                <p className="text-[10px] text-gray-500 mt-1.5">
                  Select an AI model for this concept specifically. Overrides
                  global setting.
                </p>
              </div>

              {/* Bottom Buttons */}
              <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={
                    isSavingModal ||
                    isUploadingThumb ||
                    uploadingRefSlot !== null ||
                    isOptimizing
                  }
                  onClick={() => void handleSaveConceptModal()}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#9333ea] to-[#7c3aed] hover:from-[#a855f7] hover:to-[#8b5cf6] disabled:opacity-60 text-white text-xs font-bold tracking-wider uppercase shadow-[0_0_25px_-5px_rgba(147,51,234,0.5)] active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSavingModal && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>SAVE CONCEPTS</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsConceptModalOpen(false)}
                  className="w-full py-3 rounded-xl bg-[#272630] hover:bg-[#32303e] text-gray-200 text-xs font-bold tracking-wider uppercase active:scale-[0.98] transition-all cursor-pointer"
                >
                  DONE EDITING
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DELETE CONFIRMATION */}
      {pendingDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-[#16141f] border border-red-500/30 rounded-2xl p-6 shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-red-500/15 text-red-400 flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-center text-white">
              Hapus Concept?
            </h3>
            <p className="text-xs text-gray-400 text-center mt-2">
              Apakah Anda yakin ingin menghapus konsep{' '}
              <span className="text-white font-semibold">
                &quot;{pendingDelete.title}&quot;
              </span>
              ? Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setPendingDelete(null)}
                className="flex-1 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-gray-300 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void confirmDeleteConcept()}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-xs font-semibold text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATION CONTAINER */}
      <div className="fixed bottom-5 right-5 z-[70] flex flex-col gap-2 pointer-events-none">
        {toasts.map((toast) => {
          const styleMap = {
            success: 'bg-[#131d19] border-emerald-500/40 text-emerald-300',
            error: 'bg-[#211216] border-red-500/40 text-red-300',
            info: 'bg-[#181526] border-purple-500/40 text-purple-200',
          };
          const IconComponent =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error'
                ? AlertCircle
                : Info;

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-2xl text-xs font-medium backdrop-blur-md ${styleMap[toast.type]}`}
            >
              <IconComponent className="w-4 h-4 shrink-0" />
              <span>{toast.message}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
