'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ExternalLink,
  GalleryHorizontal,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  RotateCcw,
  Shuffle,
  Trash2,
  Upload,
} from 'lucide-react';
import { uploadEventMediaToR2 } from '@/lib/client-media-upload';
import {
  type ConceptAnimationIn,
  type ConceptAnimationOut,
  type ConceptAspectRatio,
  type ConceptCornerRounding,
  type ConceptEventDescPosition,
  type ConceptSelectionNodeSettings,
  DEFAULT_CONCEPT_SELECTION_SETTINGS,
} from '@/lib/interactive-flow-types';

interface ConceptSelectionSidebarProps {
  eventCode: string;
  nodeLabel: string;
  nodeColor: string;
  settings: ConceptSelectionNodeSettings;
  conceptsCount: number | null;
  onChange: (next: ConceptSelectionNodeSettings) => void;
  onReplayAnimation: () => void;
  onDeleteNode: () => void;
  onToast: (message: string) => void;
}

const CARD_SIZE_PRESETS = [
  { key: 'compact', label: 'COMPACT', width: 180 },
  { key: 'normal', label: 'NORMAL', width: 260 },
  { key: 'large', label: 'LARGE', width: 340 },
  { key: 'xlarge', label: 'X-LARGE', width: 410 },
] as const;

const ASPECT_RATIO_OPTIONS: { value: ConceptAspectRatio; label: string }[] = [
  { value: '2:3', label: '2:3 POSTER' },
  { value: '3:4', label: '3:4 PHOTO' },
  { value: '1:1', label: '1:1 SQUARE' },
  { value: '9:16', label: '9:16 KIOSK' },
];

const ROUNDING_OPTIONS: { value: ConceptCornerRounding; label: string }[] = [
  { value: 'sharp', label: 'SHARP' },
  { value: 'round', label: 'ROUND' },
  { value: 'smooth', label: 'SMOOTH' },
  { value: 'pill', label: 'PILL' },
];

const ANIM_IN_OPTIONS: { value: ConceptAnimationIn; label: string }[] = [
  { value: 'flip3d', label: '1. FLIP 3D CARD' },
  { value: 'fadein', label: '2. FADE IN CARD' },
  { value: 'leftright', label: '3. LEFT & RIGHT IN' },
  { value: 'zoomout', label: '4. ZOOM OUT' },
];

const ANIM_OUT_OPTIONS: { value: ConceptAnimationOut; label: string }[] = [
  { value: 'split', label: '1. CENTER (SPLIT CARDS)' },
  { value: 'fade', label: '2. CENTER (FADE CARDS)' },
];

const EVENT_DESC_POS_OPTIONS: { value: ConceptEventDescPosition; label: string }[] = [
  { value: 'hidden', label: 'HIDDEN' },
  { value: 'top', label: 'TOP' },
  { value: 'bottom', label: 'BOTTOM' },
];

export default function ConceptSelectionSidebar({
  eventCode,
  nodeLabel,
  nodeColor,
  settings,
  conceptsCount,
  onChange,
  onReplayAnimation,
  onDeleteNode,
  onToast,
}: ConceptSelectionSidebarProps) {
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const vidInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);

  const update = (patch: Partial<ConceptSelectionNodeSettings>) => {
    onChange({ ...settings, ...patch });
  };

  const activePresetKey =
    settings.cardWidth <= 190
      ? 'compact'
      : settings.cardWidth <= 280
        ? 'normal'
        : settings.cardWidth <= 360
          ? 'large'
          : 'xlarge';

  const handleUploadMedia = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'image' | 'video'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const maxBytes = kind === 'image' ? 2 * 1024 * 1024 : 8 * 1024 * 1024;
    if (file.size > maxBytes) {
      onToast(
        `Ukuran ${kind === 'image' ? 'gambar' : 'video'} melebihi batas (${kind === 'image' ? '2MB' : '8MB'})!`
      );
      return;
    }

    if (kind === 'image') setIsUploadingImage(true);
    else setIsUploadingVideo(true);

    try {
      const uploaded = await uploadEventMediaToR2({
        eventCode,
        file,
        fileName: file.name,
        mimeType: file.type,
        kind,
        usage: 'concept-bg',
      });

      const url = uploaded.media?.url;
      if (!url) throw new Error('URL media tidak ditemukan.');

      if (kind === 'image') {
        update({
          bgType: 'image',
          bgImageUrl: url,
          bgImageName: file.name,
        });
        onToast('Background gambar berhasil diunggah!');
      } else {
        update({
          bgType: 'video',
          bgVideoUrl: url,
          bgVideoName: file.name,
        });
        onToast('Background video loop berhasil diunggah!');
      }
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : 'Gagal mengunggah media background.'
      );
    } finally {
      if (kind === 'image') setIsUploadingImage(false);
      else setIsUploadingVideo(false);
    }
  };

  const handleReset = () => {
    onChange({ ...DEFAULT_CONCEPT_SELECTION_SETTINGS });
    onReplayAnimation();
    onToast('Pengaturan Concept Selection dikembalikan ke default');
  };

  const activeNeonClass =
    'border-[#a753d8] bg-gradient-to-r from-[#c654ab]/15 via-[#a753d8]/15 to-[#8d52fd]/15 shadow-[0_2px_8px_rgba(141,82,253,0.14)] text-white';
  const inactiveBoxClass =
    'border-zinc-800 bg-[#18181c] text-zinc-300 hover:border-zinc-600 hover:text-white';

  return (
    <>
      {/* Sidebar Header */}
      <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <ImageIcon className="w-4 h-4 shrink-0" style={{ color: nodeColor }} />
          <span className="text-[11px] font-bold tracking-widest text-white uppercase truncate">
            {nodeLabel}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            title="Reset Pengaturan ke Default"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDeleteNode}
            title="Delete Node"
            className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Settings Content */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6">
        <div>
          <h2 className="text-xs font-extrabold tracking-wider uppercase text-white">
            CONCEPT SELECTION SETTINGS
          </h2>
          <p className="mt-1 text-[11px] text-zinc-400 leading-relaxed">
            Configure layout, grid columns, card sizes, auto-random select, and custom background.
          </p>
        </div>

        {/* 1. AUTO RANDOM SELECT */}
        <div className="p-3.5 rounded-xl bg-[#18181f] border border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-300 shrink-0 mt-0.5">
              <Shuffle className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold tracking-wider uppercase text-white">
                  AUTO RANDOM SELECT
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                    settings.autoRandom
                      ? 'bg-[#a753d8]/20 text-[#d8b4fe] border-[#a753d8]/50'
                      : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                  }`}
                >
                  {settings.autoRandom ? 'ON' : 'OFF'}
                </span>
              </div>
              <p className="text-[10px] text-zinc-400 mt-0.5 leading-snug">
                Automatically pick a random concept &amp; skip this page at runtime
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.autoRandom}
            onClick={() => update({ autoRandom: !settings.autoRandom })}
            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
              settings.autoRandom ? 'bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd]' : 'bg-zinc-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ${
                settings.autoRandom ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* 2. HEADER NAVIGATION OPTIONS */}
        <div className="space-y-2.5">
          <h3 className="text-[10px] font-bold tracking-wider uppercase text-zinc-400">
            HEADER NAVIGATION OPTIONS
          </h3>

          <label className="flex items-center gap-2.5 cursor-pointer select-none group">
            <input
              type="checkbox"
              checked={settings.showFullscreen}
              onChange={(e) => update({ showFullscreen: e.target.checked })}
              className="sr-only"
            />
            <span
              className={`w-4 h-4 rounded border flex items-center justify-center transition ${
                settings.showFullscreen
                  ? 'bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] border-[#a753d8] text-white'
                  : 'bg-zinc-900 border-zinc-600 text-transparent'
              }`}
            >
              <Check className="w-3 h-3" />
            </span>
            <span className="text-[11px] font-bold tracking-wide uppercase text-zinc-200 group-hover:text-white">
              SHOW FULLSCREEN BUTTON
            </span>
          </label>

          <label className="flex items-center gap-2.5 cursor-pointer select-none group">
            <input
              type="checkbox"
              checked={settings.showGallery}
              onChange={(e) => update({ showGallery: e.target.checked })}
              className="sr-only"
            />
            <span
              className={`w-4 h-4 rounded border flex items-center justify-center transition ${
                settings.showGallery
                  ? 'bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] border-[#a753d8] text-white'
                  : 'bg-zinc-900 border-zinc-600 text-transparent'
              }`}
            >
              <Check className="w-3 h-3" />
            </span>
            <span className="text-[11px] font-bold tracking-wide uppercase text-zinc-200 group-hover:text-white">
              SHOW GALLERY BUTTON
            </span>
          </label>
        </div>

        {/* 3. CONCEPT SELECTOR STYLE */}
        <div className="space-y-2.5">
          <h3 className="text-[10px] font-bold tracking-wider uppercase text-zinc-400">
            CONCEPT SELECTOR STYLE
          </h3>

          <div className="grid grid-cols-2 gap-2.5">
            {/* GRID LAYOUT */}
            <button
              type="button"
              onClick={() => {
                update({ selectorStyle: 'grid' });
                onReplayAnimation();
              }}
              className={`group rounded-xl border-2 overflow-hidden text-left transition-all cursor-pointer ${
                settings.selectorStyle === 'grid'
                  ? activeNeonClass
                  : 'border-zinc-800 bg-[#16161a] hover:border-zinc-700'
              }`}
            >
              <div className="h-20 w-full bg-[#0d0d11] p-2 relative overflow-hidden flex items-center justify-center">
                <div className="grid grid-cols-4 gap-1 w-full h-full opacity-85">
                  <div className="rounded bg-gradient-to-b from-zinc-700 to-zinc-900 border border-white/10" />
                  <div className="rounded bg-gradient-to-b from-purple-900/60 to-zinc-900 border border-white/10" />
                  <div className="rounded bg-gradient-to-b from-blue-900/60 to-zinc-900 border border-white/10" />
                  <div className="rounded bg-gradient-to-b from-amber-900/60 to-zinc-900 border border-white/10" />
                  <div className="rounded bg-gradient-to-b from-emerald-900/60 to-zinc-900 border border-white/10" />
                  <div className="rounded bg-gradient-to-b from-pink-900/60 to-zinc-900 border border-white/10" />
                  <div className="rounded bg-gradient-to-b from-indigo-900/60 to-zinc-900 border border-white/10" />
                  <div className="rounded bg-gradient-to-b from-rose-900/60 to-zinc-900 border border-white/10" />
                </div>
              </div>
              <div className="py-2 px-2 bg-[#16161a] border-t border-zinc-800/80 flex items-center justify-center gap-1.5">
                <LayoutGrid className="w-3 h-3 text-[#d8b4fe]" />
                <span className="text-[10px] font-extrabold tracking-wider uppercase text-white">
                  GRID LAYOUT
                </span>
              </div>
            </button>

            {/* SLIDE / CAROUSEL */}
            <button
              type="button"
              onClick={() => {
                update({ selectorStyle: 'carousel' });
                onReplayAnimation();
              }}
              className={`group rounded-xl border-2 overflow-hidden text-left transition-all cursor-pointer ${
                settings.selectorStyle === 'carousel'
                  ? activeNeonClass
                  : 'border-zinc-800 bg-[#16161a] hover:border-zinc-700'
              }`}
            >
              <div className="h-20 w-full bg-[#0d0d11] p-2 relative overflow-hidden flex items-center justify-center">
                <div className="flex items-center justify-center gap-1.5 w-full">
                  <div className="w-7 h-11 rounded bg-zinc-800/80 border border-white/10 -rotate-6 opacity-60" />
                  <div className="w-9 h-14 rounded-md bg-gradient-to-b from-[#a753d8]/40 to-zinc-900 border-2 border-[#a753d8] z-10 flex flex-col justify-end p-1">
                    <div className="h-1 w-6 bg-white/80 rounded mx-auto" />
                  </div>
                  <div className="w-7 h-11 rounded bg-zinc-800/80 border border-white/10 rotate-6 opacity-60" />
                </div>
              </div>
              <div className="py-2 px-2 bg-[#16161a] border-t border-zinc-800/80 flex items-center justify-center gap-1.5">
                <GalleryHorizontal className="w-3 h-3 text-[#d8b4fe]" />
                <span className="text-[10px] font-extrabold tracking-wider uppercase text-white">
                  CAROUSEL
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* 3B. GRID COLUMNS (2 TO 6 ACROSS) */}
        {settings.selectorStyle === 'grid' && (
          <div className="space-y-2.5 p-3.5 rounded-xl bg-[#151519] border border-[#a753d8]/35">
            <div className="flex items-center justify-between">
              <h3 className="text-[10px] font-bold tracking-wider uppercase text-zinc-300">
                GRID COLUMNS (2 TO 6)
              </h3>
              <span className="px-2 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-[10px] font-bold text-white">
                {settings.gridColumns} Columns
              </span>
            </div>
            <p className="text-[10px] text-zinc-400 leading-snug">
              Horizontal cards per row (2 to 6). Additional cards wrap automatically.
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {[2, 3, 4, 5, 6].map((col) => {
                const active = settings.gridColumns === col;
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() => update({ gridColumns: col })}
                    className={`py-2 rounded-lg border flex flex-col items-center justify-center transition cursor-pointer ${
                      active ? activeNeonClass : inactiveBoxClass
                    }`}
                  >
                    <span className="text-xs font-extrabold">{col}</span>
                    <span className="text-[8px] font-bold tracking-wider text-zinc-400 uppercase">
                      COLS
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. CONCEPT CARD SIZING */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[10px] font-bold tracking-wider uppercase text-zinc-400">
              CONCEPT CARD SIZING
            </h3>
            <span className="px-2 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-[10px] font-bold text-white">
              {settings.cardWidth}px
            </span>
          </div>
          <div>
            <div className="flex items-center justify-between text-[10px] font-semibold mb-1">
              <span className="text-zinc-500">140px</span>
              <span className="text-[#d8b4fe] font-bold">{settings.cardWidth}px</span>
              <span className="text-zinc-500">420px</span>
            </div>
            <input
              type="range"
              min={140}
              max={420}
              step={10}
              value={settings.cardWidth}
              onChange={(e) => update({ cardWidth: Number(e.target.value) })}
              className="w-full accent-[#a753d8] cursor-pointer"
            />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {CARD_SIZE_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => update({ cardWidth: preset.width })}
                className={`py-1.5 rounded-lg border text-[9px] font-bold tracking-wider uppercase transition cursor-pointer ${
                  activePresetKey === preset.key ? activeNeonClass : inactiveBoxClass
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* 5. CARD ASPECT RATIO */}
        <div className="space-y-2">
          <h3 className="text-[10px] font-bold tracking-wider uppercase text-[#d8b4fe]">
            CARD ASPECT RATIO
          </h3>
          <div className="grid grid-cols-2 gap-1.5">
            {ASPECT_RATIO_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => update({ aspectRatio: opt.value })}
                className={`py-2 px-2 rounded-lg border text-[10px] font-bold tracking-wider uppercase transition cursor-pointer ${
                  settings.aspectRatio === opt.value
                    ? activeNeonClass
                    : inactiveBoxClass
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 6. CARD CORNER ROUNDING */}
        <div className="space-y-2">
          <h3 className="text-[10px] font-bold tracking-wider uppercase text-[#d8b4fe]">
            CARD CORNER ROUNDING
          </h3>
          <div className="grid grid-cols-4 gap-1.5">
            {ROUNDING_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => update({ cornerRounding: opt.value })}
                className={`py-2 rounded-lg border text-[9px] font-bold tracking-wider uppercase transition cursor-pointer ${
                  settings.cornerRounding === opt.value
                    ? activeNeonClass
                    : inactiveBoxClass
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 7. BACKGROUND CUSTOMIZATION */}
        <div className="space-y-3 pt-2 border-t border-white/10">
          <div>
            <h3 className="text-[10px] font-bold tracking-wider uppercase text-zinc-300">
              BACKGROUND CUSTOMIZATION
            </h3>
            <p className="text-[10px] text-zinc-400 mt-0.5">
              Custom background image, looped video, or solid color for Concept Selection screen.
            </p>
          </div>

          {/* Solid Background Color */}
          <div className="p-3 rounded-xl bg-[#18181f] border border-white/10 flex items-center justify-between gap-2">
            <div>
              <span className="block text-[9px] font-bold tracking-wider uppercase text-zinc-300 mb-1.5">
                SOLID BACKGROUND COLOR
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={settings.bgColor}
                  onChange={(e) =>
                    update({ bgType: 'color', bgColor: e.target.value })
                  }
                  className="w-7 h-7 rounded cursor-pointer bg-transparent border border-zinc-600"
                />
                <button
                  type="button"
                  onClick={() =>
                    update({
                      bgType: 'default',
                      bgImageUrl: '',
                      bgImageName: '',
                      bgVideoUrl: '',
                      bgVideoName: '',
                    })
                  }
                  className="text-[10px] px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition cursor-pointer"
                >
                  Use Default Theme
                </button>
              </div>
            </div>
            <span className="text-[10px] font-mono text-zinc-400">
              {settings.bgType === 'color' ? settings.bgColor : settings.bgType}
            </span>
          </div>

          {/* Upload Background Image */}
          <div className="space-y-1">
            <label className="block text-[9px] font-bold tracking-wider uppercase text-zinc-400">
              BACKGROUND IMAGE
            </label>
            <input
              ref={imgInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleUploadMedia(e, 'image')}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploadingImage}
              onClick={() => imgInputRef.current?.click()}
              className="w-full py-2.5 px-3 rounded-xl border border-dashed border-zinc-700 hover:border-[#a753d8] bg-[#18181c] hover:bg-[#a753d8]/10 flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
            >
              {isUploadingImage ? (
                <Loader2 className="w-3.5 h-3.5 text-[#d8b4fe] animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-[#d8b4fe]" />
              )}
              <span className="text-[11px] font-semibold text-zinc-200 truncate max-w-[210px]">
                {isUploadingImage
                  ? 'Uploading image...'
                  : settings.bgType === 'image' && settings.bgImageName
                    ? settings.bgImageName
                    : 'Upload Image (Max 2MB)'}
              </span>
            </button>
          </div>

          {/* Upload Background Video Loop */}
          <div className="space-y-1">
            <label className="block text-[9px] font-bold tracking-wider uppercase text-zinc-400">
              BACKGROUND VIDEO LOOP
            </label>
            <input
              ref={vidInputRef}
              type="file"
              accept="video/mp4,video/webm"
              onChange={(e) => void handleUploadMedia(e, 'video')}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploadingVideo}
              onClick={() => vidInputRef.current?.click()}
              className="w-full py-2.5 px-3 rounded-xl border border-dashed border-zinc-700 hover:border-[#a753d8] bg-[#18181c] hover:bg-[#a753d8]/10 flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
            >
              {isUploadingVideo ? (
                <Loader2 className="w-3.5 h-3.5 text-[#d8b4fe] animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-[#d8b4fe]" />
              )}
              <span className="text-[11px] font-semibold text-zinc-200 truncate max-w-[210px]">
                {isUploadingVideo
                  ? 'Uploading video...'
                  : settings.bgType === 'video' && settings.bgVideoName
                    ? settings.bgVideoName
                    : 'Upload Video Loop (Max 8MB)'}
              </span>
            </button>
          </div>

          {/* Dimmer Overlay Opacity */}
          <div className="space-y-1 pt-1">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold tracking-wider uppercase text-zinc-300">
                DIMMER OVERLAY OPACITY
              </label>
              <span className="px-2 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-[10px] font-bold text-white">
                {settings.dimmerOpacity}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              step={5}
              value={settings.dimmerOpacity}
              onChange={(e) => update({ dimmerOpacity: Number(e.target.value) })}
              className="w-full accent-[#a753d8] cursor-pointer"
            />
          </div>
        </div>

        {/* 8. EFFECT ANIMATION TRANSITION */}
        <div className="space-y-3 pt-2 border-t border-white/10">
          <label className="flex items-center gap-2.5 cursor-pointer select-none group">
            <input
              type="checkbox"
              checked={settings.animationEnabled}
              onChange={(e) => {
                update({ animationEnabled: e.target.checked });
                if (e.target.checked) onReplayAnimation();
              }}
              className="sr-only"
            />
            <span
              className={`w-4 h-4 rounded border flex items-center justify-center transition ${
                settings.animationEnabled
                  ? 'bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] border-[#a753d8] text-white'
                  : 'bg-zinc-900 border-zinc-600 text-transparent'
              }`}
            >
              <Check className="w-3 h-3" />
            </span>
            <span className="text-[10px] font-bold tracking-wide uppercase text-zinc-200 group-hover:text-white">
              ENABLE EFFECT ANIMATION TRANSITION
            </span>
          </label>

          <div
            className={`space-y-3 transition-opacity ${
              settings.animationEnabled
                ? 'opacity-100'
                : 'opacity-40 pointer-events-none'
            }`}
          >
            <div className="space-y-1.5">
              <h4 className="text-[10px] font-bold tracking-wider uppercase text-[#d8b4fe]">
                ANIMATION IN
              </h4>
              <div className="grid grid-cols-2 gap-1.5">
                {ANIM_IN_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      update({ animationIn: opt.value });
                      onReplayAnimation();
                    }}
                    className={`py-2 px-2 rounded-lg border text-[9px] font-bold tracking-wider uppercase transition cursor-pointer ${
                      settings.animationIn === opt.value
                        ? activeNeonClass
                        : inactiveBoxClass
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <h4 className="text-[10px] font-bold tracking-wider uppercase text-[#d8b4fe]">
                ANIMATION OUT
              </h4>
              <div className="grid grid-cols-1 gap-1.5">
                {ANIM_OUT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => update({ animationOut: opt.value })}
                    className={`py-2 px-2.5 rounded-lg border text-[9px] font-bold tracking-wider uppercase transition cursor-pointer text-left ${
                      settings.animationOut === opt.value
                        ? activeNeonClass
                        : inactiveBoxClass
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 9. SHOW EVENT NAME & DESCRIPTION IN THEMES */}
        <div className="space-y-2 pt-2 border-t border-white/10">
          <h3 className="text-[10px] font-bold tracking-wider uppercase text-zinc-400">
            SHOW EVENT NAME &amp; DESCRIPTION IN THEMES
          </h3>
          <div className="grid grid-cols-3 gap-1.5">
            {EVENT_DESC_POS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => update({ eventDescPosition: opt.value })}
                className={`py-2 rounded-lg border text-[10px] font-bold tracking-wider uppercase transition cursor-pointer ${
                  settings.eventDescPosition === opt.value
                    ? activeNeonClass
                    : inactiveBoxClass
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Link to Manage Concepts Catalog */}
        {eventCode && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <Link
              href={`/event/${encodeURIComponent(eventCode)}/settings/concepts`}
              className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] hover:opacity-90 text-white text-[10px] font-bold tracking-wider flex items-center justify-center gap-2 shadow-[0_2px_8px_rgba(141,82,253,0.14)] transition"
            >
              <span>
                Kelola Daftar Konsep
                {conceptsCount !== null ? ` (${conceptsCount})` : ''}
              </span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <p className="text-[10px] text-zinc-500 leading-relaxed">
              Klik <strong>Save</strong> di pojok kanan atas untuk menyimpan pengaturan Concept Selection ke database.
            </p>
          </div>
        )}
      </div>
    </>
  );
}
