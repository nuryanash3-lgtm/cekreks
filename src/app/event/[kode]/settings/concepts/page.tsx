'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useRegisterSettingsSave } from '@/components/event/EventSettingsContext';
import { uploadEventImageToR2 } from '@/lib/client-media-upload';
import { requestOptimizeConceptPrompt } from '@/lib/concept-prompt-client';
import CekreksDiamondIcon from '@/components/icons/CekreksDiamondIcon';
import type {
  EventConceptsApiResponse,
  MasterConceptsApiResponse,
} from '@/lib/event-settings-types';

interface ConceptItem {
  id: string;
  title: string;
  subtitle?: string | null;
  type: string;
  image: string;
  referenceImageUrl?: string | null;
  prompt: string;
  modelOverride: string;
  isActive?: boolean;
}

interface TemplateItem {
  id?: string;
  title: string;
  subtitle?: string | null;
  tag: string;
  image: string;
  referenceImageUrl?: string | null;
  prompt?: string;
  modelOverride?: string;
  isPremium?: boolean;
}

type AddConceptMethod =
  | 'CREATE YOUR OWN CONCEPT'
  | 'CREATE BY AI IMAGE'
  | 'SELECT BY TEMPLATE';

// Data awal konsep
const initialConcepts: ConceptItem[] = [
  {
    id: 'starter-1',
    title: 'SCHOOL PHOTOBOOK',
    type: 'TEMPLATE CONCEPT',
    image:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=600&auto=format&fit=crop',
    prompt: '',
    modelOverride: 'default',
  },
  {
    id: 'starter-2',
    title: 'PAPPER TOM & JERRY',
    type: 'TEMPLATE CONCEPT',
    image:
      'https://images.unsplash.com/photo-1517841905240-472988babdf9?q=80&w=600&auto=format&fit=crop',
    prompt: '',
    modelOverride: 'default',
  },
  {
    id: 'starter-3',
    title: 'FRAME ART',
    type: 'TEMPLATE CONCEPT',
    image:
      'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?q=80&w=600&auto=format&fit=crop',
    prompt: '',
    modelOverride: 'default',
  },
  {
    id: 'starter-4',
    title: 'PAINT BRUSH',
    type: 'TEMPLATE CONCEPT',
    image:
      'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=600&auto=format&fit=crop',
    prompt: '',
    modelOverride: 'default',
  },
  {
    id: 'starter-5',
    title: 'DARK NEON STREET ANIME...',
    type: 'TEMPLATE CONCEPT',
    image:
      'https://images.unsplash.com/photo-1578632767115-351597cf2477?q=80&w=600&auto=format&fit=crop',
    prompt: '',
    modelOverride: 'default',
  },
  {
    id: 'starter-6',
    title: 'PHOTO BOX CEWE',
    type: 'CUSTOM CONCEPT',
    image:
      'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?q=80&w=600&auto=format&fit=crop',
    prompt: '',
    modelOverride: 'default',
  },
  {
    id: 'starter-7',
    title: 'DECORATIVE FRAME - R',
    type: 'CUSTOM CONCEPT',
    image:
      'https://images.unsplash.com/photo-1609220136736-443140cffec6?q=80&w=600&auto=format&fit=crop',
    prompt: '',
    modelOverride: 'default',
  },
  {
    id: 'starter-8',
    title: 'STUDIO MINIMALIS',
    type: 'CUSTOM CONCEPT',
    image:
      'https://images.unsplash.com/photo-1581579438747-1dc8d1e27294?q=80&w=600&auto=format&fit=crop',
    prompt: '',
    modelOverride: 'default',
  },
  {
    id: 'starter-9',
    title: 'BATIK ART CONCEPT',
    type: 'CUSTOM CONCEPT',
    image:
      'https://images.unsplash.com/photo-1606293926075-69a00dbfde81?q=80&w=600&auto=format&fit=crop',
    prompt: '',
    modelOverride: 'default',
  },
];

// Data Template Saved (lokal)
const savedTemplates: TemplateItem[] = [
  {
    title: 'SCHOOL PHOTOBOOK',
    tag: 'CUSTOM SAVED',
    image:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=600&auto=format&fit=crop',
  },
  {
    title: 'PAPPER TOM & JERRY',
    tag: 'CUSTOM SAVED',
    image:
      'https://images.unsplash.com/photo-1517841905240-472988babdf9?q=80&w=600&auto=format&fit=crop',
  },
];

let conceptLocalCounter = 0;
function nextLocalConceptId(): string {
  conceptLocalCounter += 1;
  return `local-${conceptLocalCounter}`;
}

export default function ConceptsSettingsPage() {
  const { kode } = useParams<{ kode: string }>();

  // State Utama
  const [concepts, setConcepts] = useState<ConceptItem[]>(initialConcepts);
  const [isLoadingConcepts, setIsLoadingConcepts] = useState<boolean>(() =>
    Boolean(kode)
  );
  const [isUploadingThumb, setIsUploadingThumb] = useState<boolean>(false);
  const [isUploadingRef, setIsUploadingRef] = useState<boolean>(false);

  // State Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState<boolean>(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [pendingPremiumTemplate, setPendingPremiumTemplate] =
    useState<TemplateItem | null>(null);

  // State Template Modal
  const [templateTab, setTemplateTab] = useState<'global' | 'saved'>('global');
  const [globalTemplates, setGlobalTemplates] = useState<TemplateItem[]>([]);
  const [isLoadingGlobalTemplates, setIsLoadingGlobalTemplates] =
    useState<boolean>(false);

  // State Edit / Create Modal
  const [editingConceptId, setEditingConceptId] = useState<string | null>(null);
  const [conceptName, setConceptName] = useState<string>('NEW CONCEPT');
  const [thumbnailImg, setThumbnailImg] = useState<string>(
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=600&auto=format&fit=crop'
  );
  const [refImg, setRefImg] = useState<string | null>(null);
  const [promptText, setPromptText] = useState<string>('');
  const [modelOverride, setModelOverride] = useState<string>('default');
  const [isOptimizing, setIsOptimizing] = useState<boolean>(false);
  const [isPromptHighlighted, setIsPromptHighlighted] = useState<boolean>(false);
  const [isPromptAutoGenerated, setIsPromptAutoGenerated] = useState<boolean>(false);

  // State Toast Notification
  const [toastMessage, setToastMessage] = useState<string>('');
  const [isToastVisible, setIsToastVisible] = useState<boolean>(false);

  // Refs untuk Input File, Prompt & Timer
  const thumbnailInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!kode) {
      return;
    }

    let cancelled = false;
    async function loadConcepts() {
      try {
        const res = await fetch(`/api/events/${encodeURIComponent(kode)}/concepts`, {
          cache: 'no-store',
        });
        const data = (await res.json().catch(() => null)) as
          | EventConceptsApiResponse
          | null;
        if (cancelled) return;
        if (res.ok && data?.ok && data.hasSavedConcepts && Array.isArray(data.concepts)) {
          setConcepts(
            data.concepts.map((c) => ({
              id: c.id,
              title: c.title,
              subtitle: c.subtitle,
              type: c.conceptType,
              image: c.thumbnailUrl,
              referenceImageUrl: c.referenceImageUrl,
              prompt: c.prompt,
              modelOverride: c.modelOverride,
              isActive: c.isActive,
            }))
          );
        }
      } catch (err) {
        console.error('Gagal memuat daftar konsep:', err);
      } finally {
        if (!cancelled) {
          setIsLoadingConcepts(false);
        }
      }
    }

    void loadConcepts();
    return () => {
      cancelled = true;
    };
  }, [kode]);

  const syncConceptsToServer = useCallback(
    async (items: ConceptItem[]) => {
      if (!kode) {
        return { ok: false, message: 'Kode event tidak ditemukan.' };
      }

      const res = await fetch(`/api/events/${encodeURIComponent(kode)}/concepts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          concepts: items.map((item, idx) => ({
            id: item.id,
            title: item.title,
            subtitle: item.subtitle ?? null,
            conceptType: item.type,
            thumbnailUrl: item.image,
            referenceImageUrl: item.referenceImageUrl ?? null,
            prompt: item.prompt,
            modelOverride: item.modelOverride,
            isActive: item.isActive ?? true,
            sortOrder: idx,
          })),
        }),
      });

      const data = (await res.json().catch(() => null)) as
        | EventConceptsApiResponse
        | null;
      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          message: data?.error || 'Gagal menyimpan daftar konsep.',
        };
      }

      if (Array.isArray(data.concepts)) {
        setConcepts(
          data.concepts.map((c) => ({
            id: c.id,
            title: c.title,
            subtitle: c.subtitle,
            type: c.conceptType,
            image: c.thumbnailUrl,
            referenceImageUrl: c.referenceImageUrl,
            prompt: c.prompt,
            modelOverride: c.modelOverride,
            isActive: c.isActive,
          }))
        );
      }

      return { ok: true, message: 'Daftar konsep berhasil disimpan!' };
    },
    [kode]
  );

  const handleSaveConcepts = useCallback(async () => {
    return syncConceptsToServer(concepts);
  }, [concepts, syncConceptsToServer]);

  useRegisterSettingsSave(handleSaveConcepts);

  // Fungsi Toast
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setIsToastVisible(true);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setIsToastVisible(false);
    }, 3000);
  };

  // Fungsi Hapus Konsep
  const handleDeleteConcept = (id: string, e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const nextConcepts = concepts.filter((item) => item.id !== id);
    setConcepts(nextConcepts);
    void syncConceptsToServer(nextConcepts);
    showToast('Konsep telah dihapus.');
  };

  // Buka Modal Edit
  const handleOpenEditModal = (concept: ConceptItem | null = null) => {
    if (concept) {
      setEditingConceptId(concept.id);
      setConceptName(concept.title);
      setThumbnailImg(concept.image);
      setPromptText(concept.prompt || '');
      setIsPromptAutoGenerated(false);
      setModelOverride(concept.modelOverride || 'default');
      setRefImg(concept.referenceImageUrl ?? null);
    } else {
      setEditingConceptId(null);
      setConceptName('NEW CONCEPT');
      setThumbnailImg(
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=600&auto=format&fit=crop'
      );
      setPromptText('');
      setIsPromptAutoGenerated(false);
      setModelOverride('default');
      setRefImg(null);
    }
    setIsAddModalOpen(false);
    setIsEditModalOpen(true);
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
      const refs =
        options?.nextReferenceImages ?? (refImg ? [refImg] : []);
      const result = await requestOptimizeConceptPrompt({
        conceptName: conceptName.trim() || 'NEW CONCEPT',
        thumbnailUrl: options?.nextThumbnailUrl ?? thumbnailImg,
        referenceImages: refs,
        currentPrompt: options?.currentPromptOverride ?? promptText,
      });

      if (result.prompt) {
        setPromptText(result.prompt);
        setIsPromptAutoGenerated(Boolean(options?.autoTriggered));
        setIsPromptHighlighted(true);
        setTimeout(() => setIsPromptHighlighted(false), 1200);
        showToast(
          options?.autoTriggered
            ? 'Prompt instruksi otomatis diisi dari analisis gambar konsep!'
            : 'Prompt berhasil dianalisis & dioptimalkan dengan Gemini AI!'
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Gagal mengoptimalkan prompt dengan Gemini AI.'
      );
    } finally {
      setIsOptimizing(false);
    }
  };

  // Handler Upload Gambar Thumbnail ke Cloudflare R2
  const handleThumbnailUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      showToast('Format thumbnail harus PNG, JPG/JPEG, atau WEBP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran maksimal thumbnail adalah 2MB.');
      return;
    }

    if (!kode) return;
    setIsUploadingThumb(true);
    try {
      const uploaded = await uploadEventImageToR2({
        eventCode: kode,
        file,
        fileName: file.name,
        mimeType: file.type,
        usage: 'concept',
      });
      if (uploaded.media?.url) {
        const nextUrl = uploaded.media.url;
        setThumbnailImg(nextUrl);
        showToast('Thumbnail konsep berhasil diunggah ke Cloudflare R2!');
        if (!promptText.trim() || isPromptAutoGenerated) {
          void runPromptOptimization({
            nextThumbnailUrl: nextUrl,
            currentPromptOverride: isPromptAutoGenerated ? '' : promptText,
            autoTriggered: true,
          });
        }
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengunggah thumbnail ke R2.'
      );
    } finally {
      setIsUploadingThumb(false);
    }
  };

  // Handler Upload Gambar Referensi ke Cloudflare R2
  const handleRefUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      showToast('Format referensi harus PNG, JPG/JPEG, atau WEBP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran maksimal gambar referensi adalah 2MB.');
      return;
    }

    if (!kode) return;
    setIsUploadingRef(true);
    try {
      const uploaded = await uploadEventImageToR2({
        eventCode: kode,
        file,
        fileName: file.name,
        mimeType: file.type,
        usage: 'concept',
      });
      if (uploaded.media?.url) {
        const nextRefUrl = uploaded.media.url;
        setRefImg(nextRefUrl);
        showToast('Referensi berhasil diunggah ke Cloudflare R2!');
        if (!promptText.trim() || isPromptAutoGenerated) {
          void runPromptOptimization({
            nextReferenceImages: [nextRefUrl],
            currentPromptOverride: isPromptAutoGenerated ? '' : promptText,
            autoTriggered: true,
          });
        }
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengunggah referensi ke R2.'
      );
    } finally {
      setIsUploadingRef(false);
    }
  };

  const handleFocusPromptEditor = () => {
    promptTextareaRef.current?.focus();
    setIsPromptHighlighted(true);
    setTimeout(() => setIsPromptHighlighted(false), 1000);
    showToast('Mode edit prompt aktif');
  };

  // Optimasi Prompt AI
  const handleOptimizePrompt = () => {
    void runPromptOptimization();
  };

  // Simpan Konsep Baru / Hasil Edit
  const handleSaveEditedConcept = () => {
    const finalName = conceptName.trim() || 'NEW CONCEPT';
    let nextConcepts: ConceptItem[];
    if (editingConceptId !== null) {
      nextConcepts = concepts.map((item) =>
        item.id === editingConceptId
          ? {
              ...item,
              title: finalName,
              image: thumbnailImg,
              referenceImageUrl: refImg,
              prompt: promptText,
              modelOverride,
            }
          : item
      );
    } else {
      const newConcept: ConceptItem = {
        id: nextLocalConceptId(),
        title: finalName,
        type: 'CUSTOM CONCEPT',
        image: thumbnailImg,
        referenceImageUrl: refImg,
        prompt: promptText,
        modelOverride,
        isActive: true,
      };
      nextConcepts = [newConcept, ...concepts];
    }
    setConcepts(nextConcepts);
    setIsEditModalOpen(false);
    setEditingConceptId(null);
    void syncConceptsToServer(nextConcepts);
    showToast(`Konsep "${finalName}" berhasil disimpan!`);
  };

  const loadGlobalTemplates = useCallback(async () => {
    setIsLoadingGlobalTemplates(true);
    try {
      const res = await fetch('/api/concepts/templates', { cache: 'no-store' });
      const data = (await res.json().catch(() => null)) as
        | MasterConceptsApiResponse
        | null;
      if (res.ok && data?.ok && Array.isArray(data.concepts)) {
        setGlobalTemplates(
          data.concepts.map((mc) => ({
            id: mc.id,
            title: mc.title,
            subtitle: mc.subtitle,
            tag: mc.tag || 'GLOBAL PRE-READY',
            image: mc.thumbnailUrl,
            referenceImageUrl: mc.referenceImages?.[0] ?? null,
            prompt: mc.prompt,
            modelOverride: mc.modelOverride || 'default',
            isPremium: Boolean(mc.isPremium),
          }))
        );
      }
    } catch (err) {
      console.error('Gagal memuat global pre-ready concepts:', err);
    } finally {
      setIsLoadingGlobalTemplates(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function fetchInitialGlobalTemplates() {
      try {
        const res = await fetch('/api/concepts/templates', { cache: 'no-store' });
        const data = (await res.json().catch(() => null)) as
          | MasterConceptsApiResponse
          | null;
        if (cancelled) return;
        if (res.ok && data?.ok && Array.isArray(data.concepts)) {
          setGlobalTemplates(
            data.concepts.map((mc) => ({
              id: mc.id,
              title: mc.title,
              subtitle: mc.subtitle,
              tag: mc.tag || 'GLOBAL PRE-READY',
              image: mc.thumbnailUrl,
              referenceImageUrl: mc.referenceImages?.[0] ?? null,
              prompt: mc.prompt,
              modelOverride: mc.modelOverride || 'default',
            }))
          );
        }
      } catch (err) {
        console.error('Gagal memuat global pre-ready concepts:', err);
      }
    }

    void fetchInitialGlobalTemplates();
    return () => {
      cancelled = true;
    };
  }, []);

  // Pilih Opsi di Add Concept Modal
  const handleSelectAddOption = (type: AddConceptMethod) => {
    setIsAddModalOpen(false);
    if (type === 'CREATE YOUR OWN CONCEPT') {
      handleOpenEditModal(null);
    } else if (type === 'CREATE BY AI IMAGE') {
      handleOpenEditModal(null);
      setConceptName(`AI CONCEPT ${concepts.length + 1}`);
      showToast(
        'Unggah thumbnail/referensi atau klik OPTIMIZE untuk menulis prompt AI otomatis!'
      );
    } else if (type === 'SELECT BY TEMPLATE') {
      setTemplateTab('global');
      setIsTemplateModalOpen(true);
      void loadGlobalTemplates();
    }
  };

  // Muat Template ke Grid Utama
  const handleLoadTemplate = (tpl: TemplateItem) => {
    if (tpl.isPremium) {
      setPendingPremiumTemplate(tpl);
      return;
    }
    setIsTemplateModalOpen(false);
    const newConcept: ConceptItem = {
      id: nextLocalConceptId(),
      title: tpl.title.replace('...', ''),
      subtitle: tpl.subtitle ?? null,
      type: 'TEMPLATE CONCEPT',
      image: tpl.image,
      referenceImageUrl: tpl.referenceImageUrl ?? null,
      prompt: tpl.prompt ?? '',
      modelOverride: tpl.modelOverride || 'default',
      isActive: true,
    };
    const nextConcepts = [newConcept, ...concepts];
    setConcepts(nextConcepts);
    void syncConceptsToServer(nextConcepts);
    showToast(`Template "${tpl.title}" berhasil dimuat!`);
  };

  const currentTemplatesList = templateTab === 'global' ? globalTemplates : savedTemplates;

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#070312] text-gray-200 relative overflow-x-hidden">
      {/* Custom Styles untuk Background Hexagon */}
      <style>{`
        .bg-hexagon-pattern {
          background-color: #070312;
          background-image: 
            radial-gradient(circle at 50% 50%, rgba(18, 19, 26, 0.8) 0%, rgba(7, 8, 11, 0.95) 100%),
            url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='98' viewBox='0 0 56 98'%3E%3Cg fill-rule='evenodd'%3E%3Cg id='hexagon' fill='%23202327' fill-opacity='0.25' fill-rule='nonzero'%3E%3Cpath d='M28 66L0 50L0 18L28 2L56 18L56 50L28 66ZM28 63L53 48.5L53 20.5L28 6L3 20.5L3 48.5L28 63Z'/%3E%3Cpath d='M28 98L0 82L0 50L28 34L56 50L56 82L28 98ZM28 95L53 80.5L53 52.5L28 38L3 52.5L3 80.5L28 95Z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E");
          background-attachment: fixed;
        }
        .btn-neon-purple {
          background: linear-gradient(135deg, #a855f7 0%, #d946ef 100%);
          box-shadow: 0 0 15px rgba(217, 70, 239, 0.4);
          transition: all 0.3s ease;
        }
        .btn-neon-purple:hover {
          box-shadow: 0 0 25px rgba(217, 70, 239, 0.7);
          transform: translateY(-1px);
        }
      `}</style>

      {/* MAIN CONTENT CONTAINER */}
      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full">
        {isLoadingConcepts && (
          <div className="mb-4 flex items-center gap-2 text-xs text-purple-300">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Memuat daftar konsep event...</span>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {/* ADD CONCEPT CARD */}
          <div
            onClick={() => setIsAddModalOpen(true)}
            className="border-2 border-dashed border-zinc-800 hover:border-purple-500/60 rounded-xl h-[320px] flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-all duration-300 bg-zinc-950/40 hover:bg-purple-950/10 group"
          >
            <div className="w-12 h-12 rounded-full bg-zinc-900 group-hover:bg-purple-600/20 text-gray-400 group-hover:text-purple-400 flex items-center justify-center mb-3 transition">
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 4v16m8-8H4"
                />
              </svg>
            </div>
            <span className="font-bold text-sm tracking-wider text-white group-hover:text-purple-300 transition">
              ADD CONCEPT
            </span>
            <span className="text-[11px] text-gray-500 mt-1">Choose method</span>
          </div>

          {concepts.map((concept) => (
            <div
              key={concept.id}
              onClick={() => handleOpenEditModal(concept)}
              className="relative rounded-xl overflow-hidden flex flex-col h-[320px] bg-[#12141c] border border-white/10 hover:border-fuchsia-500/50 hover:-translate-y-1 transition-all duration-300 shadow-lg hover:shadow-[0_10px_25px_-5px_rgba(0,0,0,0.6),0_0_15px_rgba(168,85,247,0.2)] group select-none cursor-pointer"
            >
              {/* Background Image */}
              <div className="absolute inset-0 z-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={concept.image}
                  alt={concept.title}
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                  onError={(e) => {
                    e.currentTarget.src = `https://placehold.co/400x600/1e2029/ffffff?text=${encodeURIComponent(
                      concept.title
                    )}`;
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-black/40" />
              </div>

              {/* Top Action Icons */}
              <div className="relative z-10 flex justify-between items-center p-3">
                <button
                  type="button"
                  onClick={(e) => e.stopPropagation()}
                  title="Drag to reorder"
                  className="w-8 h-8 rounded-md bg-black/50 backdrop-blur-md flex items-center justify-center text-gray-300 hover:text-white hover:bg-black/80 transition cursor-grab active:cursor-grabbing"
                >
                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 16 16">
                    <path d="M7 2a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm3 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM7 5a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm3 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM7 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm3 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm-3 3a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm3 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm-3 3a1 1 0 1 1-2 0 1 1 0 0 1 2 0zm3 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0z" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDeleteConcept(concept.id, e)}
                  title="Delete Concept"
                  className="w-8 h-8 rounded-md bg-black/50 backdrop-blur-md flex items-center justify-center text-gray-300 hover:text-red-400 hover:bg-black/80 transition"
                >
                  <svg
                    className="w-3.5 h-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                    />
                  </svg>
                </button>
              </div>

              {/* Bottom Info Label */}
              <div className="relative z-10 mt-auto p-4 flex flex-col">
                <h4 className="font-bold text-white text-sm tracking-wide uppercase line-clamp-1">
                  {concept.title}
                </h4>
                <span className="text-[10px] tracking-wider text-gray-400 font-semibold uppercase mt-0.5">
                  {concept.type}
                </span>
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* MODAL 1: ADD CONCEPT SELECTION */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#121319] border border-purple-500/30 rounded-2xl w-full max-w-md p-6 shadow-[0_0_50px_rgba(168,85,247,0.15)] relative">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-fuchsia-500 shadow-[0_0_8px_#d946ef]" />
                <h3 className="text-base font-bold text-white tracking-wider">
                  ADD CONCEPT
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="w-7 h-7 rounded-full bg-zinc-800/80 hover:bg-zinc-700 text-gray-400 hover:text-white flex items-center justify-center transition"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3.5">
              {/* Option 1 */}
              <button
                type="button"
                onClick={() => handleSelectAddOption('CREATE YOUR OWN CONCEPT')}
                className="w-full text-left bg-[#181a24] hover:bg-[#202330] border border-zinc-800 hover:border-purple-500/50 rounded-xl p-4 transition group flex items-start gap-4"
              >
                <div className="w-10 h-10 rounded-lg bg-zinc-900/80 border border-zinc-700/60 flex items-center justify-center text-gray-300 group-hover:text-purple-400 group-hover:border-purple-500/40 transition shrink-0">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 4v16m8-8H4"
                    />
                  </svg>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white tracking-wider group-hover:text-purple-300 transition">
                    CREATE YOUR OWN CONCEPT
                  </h4>
                  <p className="text-[11px] text-gray-400 mt-1 leading-snug">
                    Start from scratch with your own prompt, style, and optional reference images.
                  </p>
                </div>
              </button>

              {/* Option 2 */}
              <button
                type="button"
                onClick={() => handleSelectAddOption('CREATE BY AI IMAGE')}
                className="w-full text-left bg-[#181a24] hover:bg-[#202330] border border-zinc-800 hover:border-purple-500/50 rounded-xl p-4 transition group flex items-start gap-4"
              >
                <div className="w-10 h-10 rounded-lg bg-zinc-900/80 border border-zinc-700/60 flex items-center justify-center text-gray-300 group-hover:text-purple-400 group-hover:border-purple-500/40 transition shrink-0">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"
                    />
                  </svg>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white tracking-wider group-hover:text-purple-300 transition">
                    CREATE BY AI IMAGE
                  </h4>
                  <p className="text-[11px] text-gray-400 mt-1 leading-snug">
                    Upload a reference, and let Coro AI write the perfect prompt for you.
                  </p>
                </div>
              </button>

              {/* Option 3 */}
              <button
                type="button"
                onClick={() => handleSelectAddOption('SELECT BY TEMPLATE')}
                className="w-full text-left bg-[#181a24] hover:bg-[#202330] border border-zinc-800 hover:border-purple-500/50 rounded-xl p-4 transition group flex items-start gap-4"
              >
                <div className="w-10 h-10 rounded-lg bg-zinc-900/80 border border-zinc-700/60 flex items-center justify-center text-gray-300 group-hover:text-purple-400 group-hover:border-purple-500/40 transition shrink-0">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01"
                    />
                  </svg>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white tracking-wider group-hover:text-purple-300 transition">
                    SELECT BY TEMPLATE
                  </h4>
                  <p className="text-[11px] text-gray-400 mt-1 leading-snug">
                    Load ready-to-use concepts from the global or your personal gallery.
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: EDIT CONCEPT */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#121319] border border-purple-500/30 rounded-2xl w-full max-w-xl p-6 shadow-[0_0_50px_rgba(168,85,247,0.15)] relative max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-500 shadow-[0_0_8px_#d946ef]" />
                <h3 className="text-base font-bold text-white tracking-wider">
                  EDIT CONCEPT
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="w-8 h-8 rounded-full bg-zinc-800/80 hover:bg-zinc-700 text-gray-400 hover:text-white flex items-center justify-center transition"
              >
                ✕
              </button>
            </div>

            <div className="space-y-5 text-left">
              {/* CONCEPT NAME */}
              <div>
                <label className="block text-[10px] font-bold text-fuchsia-400 tracking-wider uppercase mb-2">
                  CONCEPT NAME
                </label>
                <input
                  type="text"
                  value={conceptName}
                  onChange={(e) => setConceptName(e.target.value)}
                  className="w-full bg-[#181a24] border border-zinc-800 rounded-xl px-4 py-3 text-sm tracking-wider text-white focus:outline-none focus:border-purple-500 transition"
                />
              </div>

              {/* THUMBNAIL & REFERENCES */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-bold text-fuchsia-400 tracking-wider uppercase mb-2">
                    THUMBNAIL
                  </label>
                  <div
                    onClick={() => !isUploadingThumb && thumbnailInputRef.current?.click()}
                    className="w-full h-36 rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden relative group cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumbnailImg}
                      alt="Thumbnail"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-xs text-white">
                      {isUploadingThumb ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        'CHANGE'
                      )}
                    </div>
                  </div>
                  <input
                    type="file"
                    ref={thumbnailInputRef}
                    accept="image/*"
                    className="hidden"
                    onChange={handleThumbnailUpload}
                  />
                </div>

                <div className="sm:col-span-8">
                  <label className="block text-[10px] font-bold text-fuchsia-400 tracking-wider uppercase mb-1">
                    REFERENCES (OPTIONAL)
                  </label>
                  <p className="text-[10px] text-gray-400 mb-2 leading-tight">
                    You can upload clothes, backgrounds, products, etc., and say what you want to
                    create, then click optimize.
                  </p>

                  <div className="flex items-center gap-2">
                    <div
                      onClick={() => !isUploadingRef && refInputRef.current?.click()}
                      className="w-20 h-24 rounded-xl border border-zinc-800 bg-[#181a24] flex flex-col items-center justify-center cursor-pointer hover:border-purple-500/50 transition relative overflow-hidden group"
                    >
                      <span className="text-[8px] font-bold text-gray-500 absolute top-1 left-2 z-10">
                        REF 1
                      </span>
                      {isUploadingRef ? (
                        <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
                      ) : refImg ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={refImg}
                          alt="Reference"
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[9px] font-bold text-gray-400">
                          UPLOAD
                        </span>
                      )}
                    </div>
                    <input
                      type="file"
                      ref={refInputRef}
                      accept="image/*"
                      className="hidden"
                      onChange={handleRefUpload}
                    />

                    <button
                      type="button"
                      onClick={() => refInputRef.current?.click()}
                      className="w-20 h-24 rounded-xl border border-dashed border-zinc-800 hover:border-purple-500/50 bg-[#181a24]/50 flex items-center justify-center text-gray-400 hover:text-white transition"
                    >
                      <span className="text-xl">+</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* PROMPT INSTRUCTIONS */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="block text-[10px] font-bold text-fuchsia-400 tracking-wider uppercase">
                    PROMPT INSTRUCTIONS
                  </label>
                  {isOptimizing && (
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-purple-300 animate-pulse">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>AI sedang menganalisis gambar...</span>
                    </span>
                  )}
                </div>
                <textarea
                  ref={promptTextareaRef}
                  rows={10}
                  value={promptText}
                  onChange={(e) => {
                    setPromptText(e.target.value);
                    setIsPromptAutoGenerated(false);
                  }}
                  className={`w-full bg-[#181a24] border rounded-xl p-3 text-xs text-gray-200 placeholder-gray-500 leading-relaxed focus:outline-none focus:border-purple-500 transition resize-y ${
                    isOptimizing
                      ? 'border-purple-500/60 ring-2 ring-purple-500/30'
                      : isPromptHighlighted
                        ? 'border-zinc-800 ring-2 ring-purple-500/50'
                        : 'border-zinc-800'
                  }`}
                  placeholder="Unggah thumbnail/referensi agar terisi otomatis, atau tulis catatan lalu klik OPTIMIZE..."
                />

                <div className="flex items-center justify-between mt-2 gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleFocusPromptEditor}
                    className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-gray-300 text-[10px] font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer"
                  >
                    EDIT THIS PROMPT CONCEPT
                  </button>
                  <button
                    type="button"
                    disabled={isOptimizing}
                    onClick={handleOptimizePrompt}
                    className="bg-zinc-800 hover:bg-purple-900/40 border border-purple-500/30 text-purple-300 hover:text-white disabled:opacity-60 text-[10px] font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {isOptimizing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>OPTIMIZING...</span>
                      </>
                    ) : (
                      <>
                        <span className="text-purple-400">✦</span>
                        <span>OPTIMIZE</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* AI MODEL OVERRIDE */}
              <div>
                <label className="block text-[10px] font-bold text-fuchsia-400 tracking-wider uppercase mb-1">
                  AI MODEL OVERRIDE
                </label>
                <select
                  value={modelOverride}
                  onChange={(e) => setModelOverride(e.target.value)}
                  className="w-full bg-[#181a24] border border-zinc-800 rounded-xl px-4 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-purple-500 transition"
                >
                  <option value="default">Default (Matches Main App Settings)</option>
                  <option value="flux-pro">FLUX.1 Pro (Photorealistic Booth)</option>
                  <option value="sdxl-turbo">SDXL Turbo (Fast Generation)</option>
                  <option value="nano-banana">Gemini Nano Banana (Stylized Art)</option>
                  <option value="midjourney-v6">Cekreks Portrait Engine v2.5</option>
                  <option value="v2_realistic">Realistic Photo V2</option>
                  <option value="v3_anime">Cyberpunk / Anime Style</option>
                  <option value="v1_studio">Studio Lighting XL</option>
                </select>
                <p className="text-[10px] text-gray-500 mt-1">
                  Select an AI model for this concept specifically. Overrides global setting.
                </p>
              </div>

              {/* ACTION BUTTONS */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  disabled={isUploadingThumb || isUploadingRef || isOptimizing}
                  onClick={handleSaveEditedConcept}
                  className="w-full bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white font-bold py-2.5 rounded-xl text-xs tracking-wider flex items-center justify-center gap-2 transition shadow-lg shadow-blue-900/20 cursor-pointer"
                >
                  SAVE TO MY CONCEPTS
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="w-full bg-zinc-800 hover:bg-zinc-700 text-gray-200 hover:text-white font-bold py-2.5 rounded-xl text-xs tracking-wider transition"
                >
                  DONE EDITING
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: LOAD TEMPLATES */}
      {isTemplateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#121319] border border-purple-500/30 rounded-2xl w-full max-w-4xl p-6 shadow-[0_0_50px_rgba(168,85,247,0.15)] relative max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-500 shadow-[0_0_8px_#d946ef]" />
                <h3 className="text-lg font-bold text-white tracking-wider">
                  LOAD TEMPLATES
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTemplateModalOpen(false)}
                className="w-8 h-8 rounded-full bg-zinc-800/80 hover:bg-zinc-700 text-gray-400 hover:text-white flex items-center justify-center transition"
              >
                ✕
              </button>
            </div>

            {/* Navigation Tabs */}
            <div className="grid grid-cols-2 bg-zinc-900/90 rounded-xl p-1 border border-zinc-800/80 text-xs font-bold tracking-wider mb-6">
              <button
                type="button"
                onClick={() => setTemplateTab('global')}
                className={`py-2.5 rounded-lg text-center transition ${
                  templateTab === 'global'
                    ? 'text-white bg-zinc-800 shadow'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                GLOBAL PRE-READY CONCEPTS
              </button>
              <button
                type="button"
                onClick={() => setTemplateTab('saved')}
                className={`py-2.5 rounded-lg text-center transition ${
                  templateTab === 'saved'
                    ? 'text-white bg-zinc-800 shadow'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                MY SAVED CONCEPTS
              </button>
            </div>

            {/* Template Cards Grid */}
            <div className="overflow-y-auto pr-1 flex-1">
              {templateTab === 'global' && isLoadingGlobalTemplates ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-purple-300">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memuat Global Pre-Ready Concepts...</span>
                </div>
              ) : currentTemplatesList.length === 0 ? (
                <div className="text-center py-12 text-xs text-gray-400">
                  {templateTab === 'global'
                    ? 'Belum ada Master Concept global yang tersedia dari Admin.'
                    : 'Belum ada Saved Concept.'}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
                  {currentTemplatesList.map((tpl, idx) => (
                    <div
                      key={tpl.id ?? idx}
                      className="bg-[#181a24] border border-zinc-800/80 rounded-xl p-2 flex flex-col items-center hover:border-purple-500/40 transition group"
                    >
                      <div className="relative w-full aspect-square rounded-lg overflow-hidden mb-2 bg-zinc-900">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={tpl.image}
                          alt={tpl.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          onError={(e) => {
                            e.currentTarget.src =
                              'https://placehold.co/300x300/181a24/ffffff?text=Template';
                          }}
                        />
                        {tpl.isPremium && (
                          <span
                            title="Template Premium (Berbayar)"
                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-black/65 backdrop-blur-md border border-fuchsia-500/45 flex items-center justify-center shadow-[0_0_12px_rgba(217,70,239,0.45)]"
                          >
                            <CekreksDiamondIcon className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="w-full px-1 flex flex-col text-left mb-3">
                        <h5 className="font-bold text-white text-[11px] tracking-wide truncate">
                          {tpl.title}
                        </h5>
                        <span className="text-[9px] font-bold text-fuchsia-500 tracking-tight uppercase truncate mt-0.5">
                          {tpl.tag}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleLoadTemplate(tpl)}
                        className="w-full bg-[#232733] hover:bg-purple-600 text-gray-200 hover:text-white text-[10px] font-bold py-1.5 rounded-md tracking-wider transition border border-zinc-700/50 hover:border-purple-500"
                      >
                        LOAD
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: PREMIUM TEMPLATE INFO POPUP */}
      {pendingPremiumTemplate && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#121319] border border-fuchsia-500/40 rounded-2xl w-full max-w-sm p-6 shadow-[0_0_45px_rgba(217,70,239,0.22)] relative text-center">
            <button
              type="button"
              onClick={() => setPendingPremiumTemplate(null)}
              aria-label="Tutup popup"
              className="absolute top-4 right-4 w-7 h-7 rounded-full bg-zinc-800/80 hover:bg-zinc-700 text-gray-400 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              ✕
            </button>

            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#ff4d6d]/20 via-[#d946ef]/20 to-[#8b5cf6]/20 border border-fuchsia-500/40 flex items-center justify-center mx-auto mb-4 shadow-[0_0_20px_rgba(217,70,239,0.25)]">
              <CekreksDiamondIcon className="w-6 h-6" />
            </div>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-fuchsia-500/15 border border-fuchsia-500/30 text-[10px] font-bold tracking-wider text-fuchsia-300 uppercase mb-2">
              Template Premium (Berbayar)
            </span>

            <h4 className="text-base font-bold text-white tracking-wide uppercase">
              {pendingPremiumTemplate.title}
            </h4>

            <p className="text-xs text-gray-400 mt-2 leading-relaxed">
              Template konsep ini merupakan template{' '}
              <span className="text-fuchsia-300 font-semibold">Premium / Berbayar</span>.
              Silakan hubungi Admin Cekreks atau tunggu fitur aktivasi berbayar tersedia untuk menggunakan template ini.
            </p>

            <div className="mt-5">
              <button
                type="button"
                onClick={() => setPendingPremiumTemplate(null)}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#ff4d6d] via-[#d946ef] to-[#8b5cf6] hover:opacity-90 text-white text-xs font-bold tracking-wider uppercase shadow-[0_0_20px_rgba(217,70,239,0.35)] transition cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      <div
        className={`fixed bottom-6 right-6 bg-purple-600 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 transition-all duration-300 z-50 ${
          isToastVisible
            ? 'translate-y-0 opacity-100'
            : 'translate-y-20 opacity-0 pointer-events-none'
        }`}
      >
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
          <path
            fillRule="evenodd"
            d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
            clipRule="evenodd"
          />
        </svg>
        <span className="text-xs font-semibold tracking-wider">
          {toastMessage}
        </span>
      </div>
    </div>
  );
}