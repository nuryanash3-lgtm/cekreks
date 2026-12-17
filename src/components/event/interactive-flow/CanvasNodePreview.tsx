'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Images,
  Layers,
  Maximize,
  Settings,
  Sparkles,
  TriangleAlert,
  Upload,
  VideoOff,
  X,
} from 'lucide-react';
import CanvasConceptPreview, {
  type PreviewConceptCard,
} from '@/components/event/interactive-flow/CanvasConceptPreview';
import {
  LaunchScreenPreviewFrame,
  ResultScreenPreviewFrame,
} from '@/components/event/sidebar/LivePreviewOverlay';
import type {
  EventIdentityConfig,
  EventOutputConfig,
  GuestDownloadConfig,
  OverlayPhotoSlot,
  ScreenKonvensionalConfig,
} from '@/lib/event-settings-types';
import {
  type ConceptSelectionNodeSettings,
  type FlowNode,
  normalizeConceptSelectionSettings,
} from '@/lib/interactive-flow-types';
import {
  formatSlotAspectLabel,
  getSlotAspectRatio,
  parseOverlayDimensions,
} from '@/lib/overlay-slot-detector';
import { buildCameraFilterCss } from '@/lib/screen-konvensional-helpers';

interface CanvasNodePreviewProps {
  selectedNode: FlowNode | null;
  orientation: 'PORTRAIT' | 'LANDSCAPE';
  eventTitle: string;
  eventDesc: string;
  identityConfig: EventIdentityConfig;
  outputConfig: EventOutputConfig;
  screenConfig: ScreenKonvensionalConfig;
  guestDownloadConfig: GuestDownloadConfig;
  concepts: PreviewConceptCard[];
  conceptAnimNonce: number;
  onReplayConceptAnimation: () => void;
  onToast: (message: string) => void;
}

const SAMPLE_CAMERA_PHOTO =
  'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=600&q=80';

const DEFAULT_PREVIEW_SLOTS: OverlayPhotoSlot[] = [
  { slotIndex: 1, x: 0, y: 0, width: 100, height: 100 },
  { slotIndex: 2, x: 0, y: 0, width: 100, height: 100 },
  { slotIndex: 3, x: 0, y: 0, width: 100, height: 100 },
];

function parseScreenFallbackAspect(
  aspectRatioStr: string,
  screenOrientation: 'portrait' | 'landscape'
): number {
  const parts = aspectRatioStr.split(':').map(Number);
  if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
    const raw = parts[0] / parts[1];
    if (screenOrientation === 'portrait' && raw > 1) return 1 / raw;
    if (screenOrientation === 'landscape' && raw < 1) return 1 / raw;
    return raw;
  }
  return screenOrientation === 'portrait' ? 3 / 4 : 4 / 3;
}

export default function CanvasNodePreview({
  selectedNode,
  orientation,
  eventTitle,
  eventDesc,
  identityConfig,
  outputConfig,
  screenConfig,
  guestDownloadConfig,
  concepts,
  conceptAnimNonce,
  onReplayConceptAnimation,
  onToast,
}: CanvasNodePreviewProps) {
  const [selectedTplIdx, setSelectedTplIdx] = useState(0);
  const [activePreviewSlot, setActivePreviewSlot] = useState(1);
  const nodeType = selectedNode?.type ?? 'LAUNCH_SCREEN';

  if (nodeType === 'LAUNCH_SCREEN') {
    return (
      <LaunchScreenPreviewFrame
        identityConfig={identityConfig}
        eventName={eventTitle}
        eventDesc={eventDesc}
        backgroundType={identityConfig.backgroundType}
        backgroundValue={identityConfig.backgroundValue}
        layoutMode={orientation === 'LANDSCAPE' ? 'monitor' : 'mobile'}
        className="w-full h-full rounded-none border-0"
      />
    );
  }

  if (nodeType === 'CONCEPT_SELECTION') {
    const conceptSettings: ConceptSelectionNodeSettings =
      normalizeConceptSelectionSettings(selectedNode?.settings);
    return (
      <CanvasConceptPreview
        orientation={orientation}
        eventTitle={eventTitle}
        eventDesc={eventDesc}
        settings={conceptSettings}
        concepts={concepts}
        animNonce={conceptAnimNonce}
        onReplayAnimation={onReplayConceptAnimation}
        onToast={onToast}
      />
    );
  }

  if (nodeType === 'SCREEN_KONVENSIONAL') {
    const countdown =
      screenConfig.activeMode === 'photo'
        ? screenConfig.photoSettings.before1
        : screenConfig.activeMode === 'gif'
          ? screenConfig.gifSettings.before1
          : screenConfig.activeMode === 'boomerang'
            ? screenConfig.boomSettings.countdown
            : screenConfig.videoSettings.countdown1;

    const starredTemplates = outputConfig.customOverlays.filter((t) =>
      Boolean(t.favorite)
    );
    const chosenTemplate =
      starredTemplates.length > 0
        ? starredTemplates[selectedTplIdx % starredTemplates.length]
        : outputConfig.customOverlays.find(
            (t) => t.url === outputConfig.overlayUrl
          );

    const templateSlots =
      chosenTemplate?.photoSlots && chosenTemplate.photoSlots.length > 0
        ? chosenTemplate.photoSlots
        : outputConfig.photoSlots && outputConfig.photoSlots.length > 0
          ? outputConfig.photoSlots
          : null;

    const slots = templateSlots ?? DEFAULT_PREVIEW_SLOTS;
    const totalSlots = slots.length;
    const currentSlot = ((activePreviewSlot - 1) % totalSlots) + 1;
    const parsedDims = parseOverlayDimensions(
      chosenTemplate?.dimensions || outputConfig.overlayDimensions,
      outputConfig.outputWidth,
      outputConfig.outputHeight
    );

    const fallbackAspect = parseScreenFallbackAspect(
      screenConfig.aspectRatio,
      screenConfig.orientation
    );
    const getPreviewSlotAspect = (slotNum: number): number => {
      if (!templateSlots) return fallbackAspect;
      const meta = templateSlots[slotNum - 1];
      if (!meta) return fallbackAspect;
      return getSlotAspectRatio(meta, parsedDims.width, parsedDims.height);
    };

    const activeSlotAspect = getPreviewSlotAspect(currentSlot);
    const activeAspectLabel = formatSlotAspectLabel(activeSlotAspect);

    // Exact match to Kiosk ScreenKonvensionalRunner full-height borderless spotlight math
    const containerW = orientation === 'PORTRAIT' ? 210 : 320;
    const containerH = orientation === 'PORTRAIT' ? 360 : 200;
    const spotH = Math.min(containerH, Math.round(containerW / activeSlotAspect));
    const spotW = Math.round(spotH * activeSlotAspect);

    const rotationDeg =
      screenConfig.rotation === '90'
        ? 90
        : screenConfig.rotation === '180'
          ? 180
          : screenConfig.rotation === '270'
            ? -90
            : 0;

    const ringRadius = 42;
    const ringCircumference = ringRadius * 2 * Math.PI;
    const ringStrokeColor = screenConfig.countdownColor || '#ffffff';

    const isRightThumb = screenConfig.thumbPos === 'right';
    const compactSlotsStrip =
      screenConfig.thumbnails && totalSlots > 0 ? (
        <div
          className={
            isRightThumb
              ? 'absolute right-2 top-1/2 -translate-y-1/2 z-20'
              : 'w-full flex justify-center z-20 px-1 shrink-0'
          }
        >
          <div
            className={`inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-white/15 shadow-xl ${
              isRightThumb ? 'flex-col' : 'max-w-full overflow-x-auto'
            }`}
          >
            {slots.map((slot, idx) => {
              const slotNum = idx + 1;
              const isActive = slotNum === currentSlot;
              const slotAspect = getPreviewSlotAspect(slotNum);
              const thumbH = orientation === 'PORTRAIT' ? 22 : 18;
              const thumbW = Math.max(
                16,
                Math.min(36, Math.round(thumbH * slotAspect))
              );
              return (
                <button
                  key={slot.slotIndex ?? slotNum}
                  type="button"
                  onClick={() => setActivePreviewSlot(slotNum)}
                  style={{ width: `${thumbW}px`, height: `${thumbH}px` }}
                  title={`Slot ${slotNum} (${formatSlotAspectLabel(slotAspect)})`}
                  className={`shrink-0 rounded-[4px] flex items-center justify-center border text-[7px] font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'border-white ring-1 ring-purple-400/80 bg-[#52525b] text-white scale-105'
                      : 'border-white/20 bg-neutral-800/90 text-white/85 hover:bg-neutral-700'
                  }`}
                >
                  {slotNum}
                </button>
              );
            })}
          </div>
        </div>
      ) : null;

    return (
      <div className="w-full h-full bg-[#121212] text-white flex flex-col justify-between p-2.5 select-none relative overflow-hidden">
        {/* Live Camera Background Layer */}
        {screenConfig.showLive && (
          <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80"
              alt="Camera Live View"
              className={`w-full h-full ${
                screenConfig.cropLive ? 'object-cover' : 'object-contain'
              }`}
              style={{
                transform: `${
                  screenConfig.mirrorLive ? 'scaleX(-1)' : ''
                } rotate(${rotationDeg}deg)`,
                filter: buildCameraFilterCss(screenConfig.cameraFilters),
              }}
            />
          </div>
        )}

        {/* Dynamic Full-Height Borderless Spotlight Mask */}
        <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden flex items-center justify-center">
          <div
            style={{
              width: `${spotW}px`,
              height: `${spotH}px`,
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.72)',
            }}
            className="transition-all duration-300"
          />
        </div>

        {/* TOP BAR (Persis UI Kiosk) */}
        <header className="w-full flex items-center justify-between gap-1 z-20 shrink-0">
          <div className="flex items-center gap-1 min-w-0">
            <span className="bg-[#080808] border border-[#262626] flex items-center gap-0.5 px-1.5 py-1 rounded text-[6px] font-semibold tracking-wider uppercase text-neutral-300 shadow">
              <ArrowLeft className="w-2 h-2" />
              {orientation === 'LANDSCAPE' && <span>BACK</span>}
            </span>
            {screenConfig.cancelBtn && (
              <span className="bg-[#080808] border border-[#262626] flex items-center gap-0.5 px-1.5 py-1 rounded text-[6px] font-semibold tracking-wider uppercase text-white shadow">
                <X className="w-2 h-2 text-neutral-300" />
                <span>CANCEL</span>
              </span>
            )}
          </div>

          {orientation === 'LANDSCAPE' && (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#080808]/90 border border-[#262626] text-[5.5px] font-medium tracking-wider uppercase text-neutral-300 truncate max-w-[130px]">
              <span>{screenConfig.activeMode.toUpperCase()}</span>
              <span className="text-neutral-600">•</span>
              <span className="truncate">
                SHOOT {currentSlot}/{totalSlots} ({activeAspectLabel})
              </span>
            </div>
          )}

          <div className="flex items-center gap-1 shrink-0">
            <span className="bg-[#080808] border border-[#262626] flex items-center gap-0.5 px-1.5 py-1 rounded text-[6px] font-semibold tracking-wider uppercase text-white shadow">
              <Maximize className="w-2 h-2 text-neutral-300" />
              {orientation === 'LANDSCAPE' && <span>FULL SCREEN</span>}
            </span>
            <span className="bg-[#080808] border border-[#262626] flex items-center justify-center p-1 rounded text-white shadow">
              <Settings className="w-2 h-2 text-neutral-300" />
            </span>
          </div>
        </header>

        {/* Top Shoot Strip jika thumbPos === 'top' */}
        {screenConfig.thumbPos === 'top' && compactSlotsStrip && (
          <div className="pt-1 z-20">{compactSlotsStrip}</div>
        )}
        {screenConfig.thumbPos === 'right' && compactSlotsStrip}

        {/* CENTER COUNTDOWN RING (Persis UI Kiosk) */}
        <main className="flex-1 flex flex-col items-center justify-center relative z-20 min-h-0">
          {screenConfig.headerText?.trim() && (
            <div
              style={{ fontFamily: 'var(--font-orbitron), sans-serif' }}
              className="mb-1.5 text-[8px] font-bold tracking-widest text-white uppercase drop-shadow-[0_2px_6px_rgba(168,85,247,0.8)] text-center"
            >
              {screenConfig.headerText}
            </div>
          )}
          {!screenConfig.showLive && (
            <div className="mb-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 border border-white/15 text-[6px] text-neutral-400">
              <VideoOff className="w-2 h-2" />
              <span>LIVE VIEW OFF</span>
            </div>
          )}
          <div
            className={`relative flex items-center justify-center ${
              orientation === 'PORTRAIT' ? 'w-20 h-20' : 'w-16 h-16'
            }`}
          >
            <svg className="w-full h-full" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="transparent"
                stroke="#1c1c1c"
                strokeWidth="2.5"
              />
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="transparent"
                stroke={ringStrokeColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={`${ringCircumference} ${ringCircumference}`}
                strokeDashoffset={-(ringCircumference * 0.2)}
                style={{
                  transform: 'rotate(-90deg)',
                  transformOrigin: '50% 50%',
                }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                style={{ color: ringStrokeColor }}
                className={`${
                  orientation === 'PORTRAIT' ? 'text-2xl' : 'text-xl'
                } font-normal leading-none`}
              >
                {countdown}
              </span>
              {!screenConfig.autoTrigger && (
                <span className="text-[5px] uppercase tracking-widest text-neutral-300 mt-0.5">
                  TAP TO START
                </span>
              )}
            </div>
          </div>
        </main>

        {/* Bottom Shoot Strip & START button */}
        <div className="z-20 flex flex-col items-center gap-1">
          {screenConfig.useStartButton && (
            <span className="px-4 py-0.5 rounded-md bg-[#a818ff] text-[#fef08a] text-[7px] tracking-[0.14em] uppercase shadow-[0_0_10px_rgba(168,24,255,0.6)]">
              START
            </span>
          )}
          {screenConfig.thumbPos === 'bottom' && compactSlotsStrip}
        </div>
      </div>
    );
  }

  if (nodeType === 'RESULT_SCREEN') {
    return (
      <ResultScreenPreviewFrame
        guestConfig={guestDownloadConfig}
        onNotice={onToast}
        className="w-full h-full rounded-none border-0"
      />
    );
  }

  if (nodeType === 'TEMPLATE_SELECTION') {
    const starredTemplates = outputConfig.customOverlays.filter((t) =>
      Boolean(t.favorite)
    );
    const activePreviewTplIdx =
      starredTemplates.length > 0 ? selectedTplIdx % starredTemplates.length : 0;

    return (
      <div className="w-full h-full bg-[#09080f] p-2.5 flex flex-col justify-between gap-1.5 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-45 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 15%, rgba(168,85,247,0.45) 0%, transparent 70%)',
          }}
        />

        {/* Header persis UI Kiosk */}
        <div className="relative z-10 text-center shrink-0">
          <div className="font-cyber text-[9px] font-extrabold tracking-widest text-white uppercase drop-shadow-[0_0_8px_rgba(168,85,247,0.7)]">
            CHOOSE TEMPLATE
          </div>
          <div className="text-[6px] font-cyber tracking-widest text-purple-300/75 uppercase">
            SELECT YOUR TEMPLATE SCREEN
          </div>
        </div>

        {starredTemplates.length > 0 ? (
          <>
            {/* Scroll wrapper terpisah di luar flex-wrap agar kartu tidak pernah tertumpuk saat > 4 item */}
            <div className="relative z-10 flex-1 min-h-0 w-full overflow-y-auto purple-scrollbar px-1 py-1">
              <div className="flex flex-wrap items-start justify-center gap-2">
                {starredTemplates.map((tpl, idx) => {
                  const isSelected = idx === activePreviewTplIdx;
                  const slotCount = tpl.photoSlots?.length;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedTplIdx(idx)}
                      className={`relative shrink-0 aspect-[2/3] ${
                        orientation === 'PORTRAIT' ? 'w-[76px]' : 'w-[62px]'
                      } rounded-lg overflow-hidden border bg-[#0f0a1e] flex flex-col justify-between text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-purple-400 shadow-[0_0_12px_rgba(168,85,247,0.65)] ring-1 ring-purple-400/70'
                          : 'border-white/15 hover:border-purple-400/60'
                      }`}
                    >
                      {/* Sample photo backdrop */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={SAMPLE_CAMERA_PHOTO}
                        alt="Sample Preview"
                        className="absolute inset-0 w-full h-full object-cover opacity-75 pointer-events-none"
                      />
                      {/* Overlay PNG Template */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={tpl.url}
                        alt={tpl.name}
                        className="absolute inset-0 w-full h-full object-contain z-10 pointer-events-none"
                      />

                      {/* Top Badges: Kotak & Centang */}
                      <div className="relative z-20 p-1 flex justify-between items-start gap-1">
                        {Array.isArray(tpl.photoSlots) ? (
                          slotCount && slotCount > 0 ? (
                            <span className="px-1 py-0.5 rounded bg-black/80 border border-white/15 text-[5px] font-bold text-purple-200 inline-flex items-center gap-0.5">
                              <Camera className="w-2 h-2 text-purple-300" />
                              <span>{slotCount}</span>
                            </span>
                          ) : (
                            <span className="px-1 py-0.5 rounded bg-rose-950/90 border border-rose-400/50 text-[5px] font-bold text-rose-200 inline-flex items-center gap-0.5">
                              <TriangleAlert className="w-2 h-2 text-rose-300" />
                              <span>0</span>
                            </span>
                          )
                        ) : (
                          <span />
                        )}
                        {isSelected && (
                          <span className="w-3 h-3 rounded-full bg-purple-600 text-white flex items-center justify-center shadow">
                            <Check className="w-2 h-2 stroke-[3]" />
                          </span>
                        )}
                      </div>

                      {/* Bottom Gradient Name & Dimensions */}
                      <div className="relative z-20 bg-gradient-to-t from-black/95 via-black/65 to-transparent pt-3 pb-1 px-1.5">
                        <div className="font-cyber text-[5.5px] font-bold text-white truncate uppercase">
                          {tpl.name}
                        </div>
                        {tpl.dimensions && (
                          <div className="text-[4.5px] text-purple-300/85 truncate">
                            {tpl.dimensions}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="relative z-10 flex justify-center shrink-0 pt-0.5">
              <span className="px-3 py-1 rounded bg-gradient-to-r from-[#ff4d6d] via-[#d946ef] to-[#8b5cf6] text-[6.5px] font-bold tracking-wider uppercase text-white shadow-[0_0_12px_rgba(217,70,239,0.45)] inline-flex items-center gap-1">
                <span>CONFIRM TEMPLATE</span>
                <ArrowRight className="w-2 h-2" />
              </span>
            </div>
          </>
        ) : (
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-2 gap-1.5">
            <Layers className="w-5 h-5 text-purple-400" />
            <p className="text-[7px] text-zinc-300 leading-snug">
              Belum ada template Favorit (★) di Output &amp; Overlay
            </p>
          </div>
        )}
      </div>
    );
  }

  if (nodeType === 'CAMERA_CAPTURE') {
    return (
      <div className="w-full h-full bg-[#09080f] p-2.5 flex flex-col justify-between gap-2 relative overflow-hidden">
        <div className="flex items-center justify-between text-[7px] text-zinc-300">
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/60 border border-white/15">
            <ArrowLeft className="w-2 h-2" /> BACK
          </span>
          <span className="font-cyber font-bold text-purple-300 tracking-wider">
            STRIKE A POSE
          </span>
          <span className="w-8" />
        </div>

        <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden border border-purple-500/50 bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={SAMPLE_CAMERA_PHOTO}
            alt="Camera Preview"
            className="w-full h-full object-cover opacity-85"
          />
          <div className="absolute bottom-2 inset-x-0 flex justify-center">
            <div className="bg-black/75 border border-white/15 rounded-lg px-2 py-1 flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-600 text-[6px] font-bold text-white">
                <Camera className="w-2 h-2" /> TAKE PHOTO
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-800 border border-white/15 text-[6px] font-bold text-zinc-200">
                <Upload className="w-2 h-2" /> UPLOAD
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (nodeType === 'AI_PROCESSING') {
    return (
      <div className="w-full h-full bg-[#09080f] p-4 flex flex-col items-center justify-center text-center gap-3 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-45 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 45%, rgba(99,102,241,0.45) 0%, transparent 70%)',
          }}
        />
        <div className="relative z-10 w-10 h-10 rounded-xl bg-purple-600/20 border border-purple-500/40 flex items-center justify-center text-purple-300 shadow-[0_0_20px_rgba(168,85,247,0.35)]">
          <Sparkles className="w-5 h-5 animate-pulse" />
        </div>
        <div className="relative z-10 space-y-0.5">
          <div className="font-cyber text-[10px] font-extrabold tracking-widest text-white uppercase">
            AI PROCESSING
          </div>
          <div className="text-[7px] text-zinc-400 uppercase tracking-widest">
            GENERATING RESULT...
          </div>
        </div>
        <div className="relative z-10 w-full max-w-[170px] space-y-1">
          <div className="flex justify-between text-[7px] font-mono text-purple-300">
            <span>PROGRESS</span>
            <span>68%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-black/80 border border-white/15 p-0.5">
            <div className="h-full w-[68%] rounded-full bg-gradient-to-r from-[#ff4d6d] via-[#d946ef] to-[#8b5cf6]" />
          </div>
        </div>
      </div>
    );
  }

  if (nodeType === 'GALLERY_SCREEN') {
    return (
      <div className="w-full h-full bg-[#09080f] p-2.5 flex flex-col justify-between gap-2 relative overflow-hidden">
        <div className="flex items-center justify-between text-[7px] text-white">
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/60 border border-white/15">
            <ArrowLeft className="w-2 h-2" /> BACK
          </span>
          <span className="font-cyber font-bold tracking-wider text-purple-300 flex items-center gap-1">
            <Images className="w-2.5 h-2.5" /> GALLERY
          </span>
          <span className="w-8" />
        </div>
        <div
          className={`flex-1 min-h-0 grid ${
            orientation === 'PORTRAIT' ? 'grid-cols-2' : 'grid-cols-3'
          } gap-1.5 overflow-hidden`}
        >
          {concepts.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="aspect-[3/4] rounded-lg overflow-hidden border border-white/15 bg-zinc-900"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.thumbnailUrl}
                alt={item.title}
                className="w-full h-full object-cover"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative flex flex-col items-center justify-center text-center p-4 overflow-hidden">
      <div
        className="absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 50%, #581c87 0%, #09090b 85%)',
        }}
      />
      <div
        className="absolute inset-0 bg-black"
        style={{ opacity: ((identityConfig.backgroundDimmer ?? 40) / 100) * 0.85 }}
      />
      <div className="relative z-10 flex flex-col items-center gap-1.5">
        <span className="font-cyber text-[10px] font-extrabold tracking-widest text-white uppercase">
          {eventTitle || 'ARTBOOTH'}
        </span>
        <span className="text-[8px] text-zinc-300 tracking-wider uppercase">
          {selectedNode?.label || 'PREVIEW'}
        </span>
        <span className="mt-1 px-2.5 py-1 rounded bg-purple-600 text-[7px] font-bold tracking-wider uppercase text-white shadow">
          {selectedNode?.subtitle || 'NODE'}
        </span>
      </div>
    </div>
  );
}
