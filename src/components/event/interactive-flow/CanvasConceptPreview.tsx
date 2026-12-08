'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Images,
  Maximize2,
  Play,
  Shuffle,
} from 'lucide-react';
import type { ConceptSelectionNodeSettings } from '@/lib/interactive-flow-types';

export interface PreviewConceptCard {
  id: string;
  title: string;
  subtitle?: string | null;
  thumbnailUrl: string;
}

const FALLBACK_PREVIEW_CONCEPTS: PreviewConceptCard[] = [
  {
    id: 'prev-1',
    title: 'PORTRAIT MONOCHROME',
    subtitle: 'STUDIO B&W',
    thumbnailUrl:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 'prev-2',
    title: 'NEON CYBERPUNK',
    subtitle: 'SCI-FI 2099',
    thumbnailUrl:
      'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 'prev-3',
    title: 'SCHOOL YEARBOOK',
    subtitle: 'RETRO 90S',
    thumbnailUrl:
      'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 'prev-4',
    title: 'ROYAL FANTASY',
    subtitle: 'KINGDOM',
    thumbnailUrl:
      'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 'prev-5',
    title: 'VINTAGE WESTERN',
    subtitle: 'COWBOY',
    thumbnailUrl:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=500&q=80',
  },
  {
    id: 'prev-6',
    title: 'ANIME ILLUSTRATION',
    subtitle: '2D ART',
    thumbnailUrl:
      'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=500&q=80',
  },
];

function getRoundingClass(rounding: ConceptSelectionNodeSettings['cornerRounding']) {
  switch (rounding) {
    case 'sharp':
      return 'rounded-none';
    case 'round':
      return 'rounded-md';
    case 'pill':
      return 'rounded-2xl';
    case 'smooth':
    default:
      return 'rounded-xl';
  }
}

function getAspectClass(ratio: ConceptSelectionNodeSettings['aspectRatio']) {
  switch (ratio) {
    case '3:4':
      return 'aspect-[3/4]';
    case '1:1':
      return 'aspect-square';
    case '9:16':
      return 'aspect-[9/16]';
    case '2:3':
    default:
      return 'aspect-[2/3]';
  }
}

function getAnimInClass(settings: ConceptSelectionNodeSettings) {
  if (!settings.animationEnabled) return '';
  switch (settings.animationIn) {
    case 'flip3d':
      return 'cs-anim-flip3d';
    case 'fadein':
      return 'cs-anim-fadein';
    case 'leftright':
      return 'cs-anim-leftright';
    case 'zoomout':
      return 'cs-anim-zoomout';
    default:
      return '';
  }
}

interface CanvasConceptPreviewProps {
  orientation: 'PORTRAIT' | 'LANDSCAPE';
  eventTitle: string;
  eventDesc: string;
  settings: ConceptSelectionNodeSettings;
  concepts: PreviewConceptCard[];
  animNonce: number;
  onReplayAnimation: () => void;
  onToast: (message: string) => void;
}

export default function CanvasConceptPreview({
  orientation,
  eventTitle,
  eventDesc,
  settings,
  concepts,
  animNonce,
  onReplayAnimation,
  onToast,
}: CanvasConceptPreviewProps) {
  const list = concepts.length > 0 ? concepts : FALLBACK_PREVIEW_CONCEPTS;
  const [activeIndex, setActiveIndex] = useState(0);
  const safeIdx = activeIndex % list.length;

  const scaleFactor = 0.72 + ((settings.cardWidth - 140) / (420 - 140)) * 0.5;
  const roundClass = getRoundingClass(settings.cornerRounding);
  const aspectClass = getAspectClass(settings.aspectRatio);
  const animClass = getAnimInClass(settings);

  const gridColsClass =
    settings.gridColumns === 2
      ? 'grid-cols-2'
      : settings.gridColumns === 3
        ? 'grid-cols-3'
        : settings.gridColumns === 5
          ? 'grid-cols-5'
          : settings.gridColumns === 6
            ? 'grid-cols-6'
            : 'grid-cols-4';

  const baseCardW = orientation === 'PORTRAIT' ? 70 : 78;
  const centerW = Math.round(baseCardW * scaleFactor);
  const sideW = Math.round(centerW * 0.72);

  const prevIdx = (safeIdx - 1 + list.length) % list.length;
  const nextIdx = (safeIdx + 1) % list.length;

  return (
    <div className="w-full h-full relative flex flex-col justify-between p-2.5 overflow-hidden">
      <style>{`
        @keyframes csFlip3DIn {
          0% { opacity: 0; transform: perspective(600px) rotateY(70deg) scale(0.85); }
          100% { opacity: 1; transform: perspective(600px) rotateY(0deg) scale(1); }
        }
        @keyframes csFadeIn {
          0% { opacity: 0; transform: translateY(10px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes csLeftRightIn {
          0% { opacity: 0; transform: translateX(-24px); }
          100% { opacity: 1; transform: translateX(0); }
        }
        @keyframes csZoomOutIn {
          0% { opacity: 0; transform: scale(1.22); }
          100% { opacity: 1; transform: scale(1); }
        }
        .cs-anim-flip3d { animation: csFlip3DIn 0.5s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        .cs-anim-fadein { animation: csFadeIn 0.4s ease-out forwards; }
        .cs-anim-leftright { animation: csLeftRightIn 0.4s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        .cs-anim-zoomout { animation: csZoomOutIn 0.4s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
      `}</style>

      {/* Background Layer */}
      <div
        className="absolute inset-0 z-0"
        style={{
          backgroundColor:
            settings.bgType === 'color' ? settings.bgColor : '#0b0816',
        }}
      >
        {settings.bgType === 'default' && (
          <div
            className="w-full h-full"
            style={{
              backgroundImage:
                'radial-gradient(circle at 50% 35%, rgba(147,51,234,0.45) 0%, rgba(15,10,30,0.95) 75%)',
            }}
          />
        )}
        {settings.bgType === 'image' && settings.bgImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={settings.bgImageUrl}
            alt="Concept Background"
            className="w-full h-full object-cover"
          />
        )}
        {settings.bgType === 'video' && settings.bgVideoUrl && (
          <video
            src={settings.bgVideoUrl}
            autoPlay
            loop
            muted
            playsInline
            className="w-full h-full object-cover"
          />
        )}
      </div>

      {/* Dimmer Overlay */}
      <div
        className="absolute inset-0 z-10 bg-black transition-opacity duration-150 pointer-events-none"
        style={{ opacity: settings.dimmerOpacity / 100 }}
      />

      {/* Screen Content */}
      <div className="relative z-20 flex flex-col h-full justify-between gap-1.5">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-1">
          <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/55 border border-white/15 text-[7px] font-bold uppercase text-white">
            <ArrowLeft className="w-2 h-2" /> BACK
          </span>

          <span className="font-cyber text-[8px] font-extrabold tracking-widest uppercase text-white truncate">
            CHOOSE CONCEPT
          </span>

          <div className="flex items-center gap-1">
            {settings.showGallery && (
              <span
                title="Gallery Button"
                className="p-1 rounded bg-black/55 border border-white/15 text-white"
              >
                <Images className="w-2 h-2" />
              </span>
            )}
            {settings.showFullscreen && (
              <span
                title="Fullscreen Button"
                className="p-1 rounded bg-black/55 border border-white/15 text-white"
              >
                <Maximize2 className="w-2 h-2" />
              </span>
            )}
          </div>
        </div>

        {/* Event Name & Description (TOP) */}
        {settings.eventDescPosition === 'top' && (
          <div className="text-center px-1.5 py-1 rounded bg-black/45 border border-white/10 backdrop-blur-xs">
            <div className="text-[7px] font-bold text-purple-300 uppercase truncate">
              {eventTitle || 'ARTBOOTH'}
            </div>
            {eventDesc && (
              <div className="text-[6px] text-zinc-300 truncate">{eventDesc}</div>
            )}
          </div>
        )}

        {/* Cards Area */}
        <div
          key={`${settings.selectorStyle}-${settings.animationIn}-${animNonce}`}
          className="flex-1 min-h-0 flex items-center justify-center overflow-hidden relative"
        >
          {settings.selectorStyle === 'carousel' ? (
            <div className="relative w-full h-full flex items-center justify-center">
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => (prev - 1 + list.length) % list.length)
                }
                className="absolute left-0 z-30 w-5 h-5 rounded-full bg-black/65 hover:bg-purple-600 border border-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>

              <div className="flex items-center justify-center gap-1.5">
                {list.length > 1 && (
                  <div
                    onClick={() => setActiveIndex(prevIdx)}
                    style={{ width: `${sideW}px` }}
                    className={`${aspectClass} ${roundClass} ${animClass} relative overflow-hidden border border-white/20 opacity-60 cursor-pointer shrink-0`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={list[prevIdx].thumbnailUrl}
                      alt={list[prevIdx].title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent flex items-end justify-center p-1">
                      <span className="text-[5px] font-bold text-white uppercase truncate">
                        {list[prevIdx].title}
                      </span>
                    </div>
                  </div>
                )}

                <div
                  onClick={() => onToast(`Konsep aktif: ${list[safeIdx].title}`)}
                  style={{ width: `${centerW}px` }}
                  className={`${aspectClass} ${roundClass} ${animClass} relative overflow-hidden border-2 border-purple-400 shadow-[0_0_16px_rgba(168,85,247,0.65)] z-20 cursor-pointer shrink-0`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={list[safeIdx].thumbnailUrl}
                    alt={list[safeIdx].title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/20 to-transparent flex flex-col justify-end p-1 text-center">
                    <span className="text-[6px] font-extrabold text-white uppercase leading-tight line-clamp-2">
                      {list[safeIdx].title}
                    </span>
                  </div>
                </div>

                {list.length > 1 && (
                  <div
                    onClick={() => setActiveIndex(nextIdx)}
                    style={{ width: `${sideW}px` }}
                    className={`${aspectClass} ${roundClass} ${animClass} relative overflow-hidden border border-white/20 opacity-60 cursor-pointer shrink-0`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={list[nextIdx].thumbnailUrl}
                      alt={list[nextIdx].title}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent flex items-end justify-center p-1">
                      <span className="text-[5px] font-bold text-white uppercase truncate">
                        {list[nextIdx].title}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % list.length)}
                className="absolute right-0 z-30 w-5 h-5 rounded-full bg-black/65 hover:bg-purple-600 border border-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <div className="w-full h-full overflow-y-auto purple-scrollbar px-0.5 flex items-start justify-center">
              <div
                className={`grid ${gridColsClass} gap-1 w-full`}
                style={{
                  transform: `scale(${Math.min(1.04, Math.max(0.84, scaleFactor))})`,
                  transformOrigin: 'top center',
                }}
              >
                {list.map((item, idx) => {
                  const isSelected = idx === safeIdx;
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setActiveIndex(idx);
                        onToast(`Konsep dipilih: ${item.title}`);
                      }}
                      style={
                        settings.animationEnabled
                          ? { animationDelay: `${idx * 40}ms` }
                          : undefined
                      }
                      className={`${aspectClass} ${roundClass} ${animClass} relative overflow-hidden bg-zinc-900 cursor-pointer transition-all ${
                        isSelected
                          ? 'border-2 border-purple-400 shadow-[0_0_8px_rgba(168,85,247,0.7)]'
                          : 'border border-white/20'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent flex items-end justify-center p-0.5">
                        <span className="text-[5px] font-bold text-white uppercase leading-tight line-clamp-1">
                          {item.title}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Event Name & Description (BOTTOM) */}
        {settings.eventDescPosition === 'bottom' && (
          <div className="text-center px-1.5 py-1 rounded bg-black/45 border border-white/10 backdrop-blur-xs">
            <div className="text-[7px] font-bold text-purple-300 uppercase truncate">
              {eventTitle || 'ARTBOOTH'}
            </div>
            {eventDesc && (
              <div className="text-[6px] text-zinc-300 truncate">{eventDesc}</div>
            )}
          </div>
        )}

        {/* Bottom Mode Badge + Quick Replay/Random */}
        <div className="flex items-center justify-between gap-1">
          <span className="px-1.5 py-0.5 rounded-full bg-black/60 border border-purple-500/30 text-[6px] font-semibold tracking-wider text-purple-200 uppercase truncate">
            {settings.autoRandom
              ? 'AUTO RANDOM • SKIP'
              : settings.selectorStyle === 'grid'
                ? `GRID ${settings.gridColumns}C • ${settings.aspectRatio}`
                : `CAROUSEL • ${settings.aspectRatio}`}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onReplayAnimation}
              title="Replay Animation"
              className="p-1 rounded bg-black/60 hover:bg-purple-600/60 border border-white/15 text-purple-300 cursor-pointer"
            >
              <Play className="w-2 h-2" />
            </button>
            <button
              type="button"
              onClick={() => {
                const rand = Math.floor(Math.random() * list.length);
                setActiveIndex(rand);
                onToast(`Random pick: ${list[rand].title}`);
              }}
              title="Random Pick"
              className="p-1 rounded bg-black/60 hover:bg-purple-600/60 border border-white/15 text-zinc-300 cursor-pointer"
            >
              <Shuffle className="w-2 h-2" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
