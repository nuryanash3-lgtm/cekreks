'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Images,
  Layers,
  Sparkles,
  TriangleAlert,
  Upload,
  Wand2,
} from 'lucide-react';
import CanvasConceptPreview, {
  type PreviewConceptCard,
} from '@/components/event/interactive-flow/CanvasConceptPreview';
import {
  LaunchScreenPreviewFrame,
  ResultScreenPreviewFrame,
  ScreenKonvensionalPreviewFrame,
} from '@/components/event/sidebar/LivePreviewOverlay';
import type {
  EventIdentityConfig,
  EventOutputConfig,
  GuestDownloadConfig,
  ScreenKonvensionalConfig,
} from '@/lib/event-settings-types';
import {
  type ConceptSelectionNodeSettings,
  type FlowNode,
  normalizeConceptSelectionSettings,
  normalizePostProcessingSettings,
} from '@/lib/interactive-flow-types';
import { buildPostProcessingPreviewFilterCss } from '@/lib/post-processing-engine';

interface CanvasNodePreviewProps {
  eventCode?: string;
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

export default function CanvasNodePreview({
  eventCode = '',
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
  const [screenPreviewView, setScreenPreviewView] = useState<'live' | 'review'>('live');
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
    return (
      <ScreenKonvensionalPreviewFrame
        eventCode={eventCode}
        screenConfig={screenConfig}
        customOverlays={outputConfig.customOverlays}
        activeOverlayUrl={outputConfig.overlayUrl}
        activeOverlayName={outputConfig.overlayName}
        activeOverlayDimensions={outputConfig.overlayDimensions}
        deviceMode={orientation === 'LANDSCAPE' ? 'tablet' : 'mobile'}
        containerWidth={orientation === 'LANDSCAPE' ? 320 : 210}
        containerHeight={orientation === 'LANDSCAPE' ? 200 : 360}
        previewView={screenPreviewView}
        onChangePreviewView={setScreenPreviewView}
        onToast={(msg) => onToast(msg)}
        className="w-full h-full rounded-none border-0"
      />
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
          <div className="text-[9px] font-extrabold tracking-widest text-white uppercase drop-shadow-[0_0_8px_rgba(168,85,247,0.7)]">
            CHOOSE TEMPLATE
          </div>
          <div className="text-[6px] tracking-widest text-[#d8b4fe]/80 uppercase">
            SELECT YOUR TEMPLATE SCREEN
          </div>
        </div>

        {starredTemplates.length > 0 ? (
          <>
            {/* Scroll wrapper terpisah di luar flex-wrap agar kartu tidak pernah tertumpuk saat > 4 item */}
            <div className="relative z-10 flex-1 min-h-0 w-full overflow-y-auto px-1 py-1">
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
                      } rounded-lg overflow-hidden border bg-[#0e091a] flex flex-col justify-between text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#a753d8] shadow-[0_2px_8px_rgba(141,82,253,0.22)] ring-1 ring-[#a753d8]/70'
                          : 'border-white/15 hover:border-[#a753d8]/60'
                      }`}
                    >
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
                          <span className="w-3 h-3 rounded-full bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-white flex items-center justify-center shadow">
                            <Check className="w-2 h-2 stroke-[3]" />
                          </span>
                        )}
                      </div>

                      {/* Bottom Gradient Name & Dimensions */}
                      <div className="relative z-20 bg-gradient-to-t from-black/95 via-black/65 to-transparent pt-3 pb-1 px-1.5">
                        <div className="text-[5.5px] font-bold text-white truncate uppercase">
                          {tpl.name}
                        </div>
                        {tpl.dimensions && (
                          <div className="text-[4.5px] text-[#d8b4fe]/85 truncate">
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
              <span className="px-3 py-1 rounded bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-[6.5px] font-bold tracking-wider uppercase text-white shadow-sm inline-flex items-center gap-1">
                <span>CONFIRM TEMPLATE</span>
                <ArrowRight className="w-2 h-2" />
              </span>
            </div>
          </>
        ) : (
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-2 gap-1.5">
            <Layers className="w-5 h-5 text-[#d8b4fe]" />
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
          <span className="font-bold text-[#d8b4fe] tracking-wider">
            STRIKE A POSE
          </span>
          <span className="w-8" />
        </div>

        <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden border border-[#a753d8]/50 bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={SAMPLE_CAMERA_PHOTO}
            alt="Camera Preview"
            className="w-full h-full object-cover opacity-85"
          />
          <div className="absolute bottom-2 inset-x-0 flex justify-center">
            <div className="bg-black/75 border border-white/15 rounded-lg px-2 py-1 flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-[6px] font-bold text-white">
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
        <div className="relative z-10 w-10 h-10 rounded-xl bg-[#a753d8]/20 border border-[#a753d8]/40 flex items-center justify-center text-[#d8b4fe]">
          <Sparkles className="w-5 h-5 animate-pulse" />
        </div>
        <div className="relative z-10 space-y-0.5">
          <div className="text-[10px] font-extrabold tracking-widest text-white uppercase">
            AI PROCESSING
          </div>
          <div className="text-[7px] text-zinc-400 uppercase tracking-widest">
            GENERATING RESULT...
          </div>
        </div>
        <div className="relative z-10 w-full max-w-[170px] space-y-1">
          <div className="flex justify-between text-[7px] font-mono text-[#d8b4fe]">
            <span>PROGRESS</span>
            <span>68%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-black/80 border border-white/15 p-0.5">
            <div className="h-full w-[68%] rounded-full bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd]" />
          </div>
        </div>
      </div>
    );
  }

  if (nodeType === 'POST_PROCESSING') {
    const pp = normalizePostProcessingSettings(selectedNode?.settings);
    const previewFilterCss = buildPostProcessingPreviewFilterCss(pp);
    const dropletShort = pp.dropletPath
      ? pp.dropletPath.split(/[/\\]/).pop()
      : 'Auto Tone Polish';
    const isAnyEnabled = pp.beautyEnabled || pp.filtersEnabled || pp.postProcEnabled;

    return (
      <div className="w-full h-full bg-[#09080f] p-2.5 flex flex-col justify-between gap-1.5 relative overflow-hidden">
        <div className="flex items-center justify-between text-[7px] text-zinc-200 shrink-0">
          <span className="inline-flex items-center gap-1 font-bold tracking-wider text-purple-300 uppercase">
            <Wand2 className="w-2.5 h-2.5" />
            <span>POST PROCESSING</span>
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[6px] font-bold uppercase ${
              isAnyEnabled
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                : 'bg-zinc-700/40 text-zinc-400 border border-white/10'
            }`}
          >
            {isAnyEnabled ? 'AUTO EDIT ON' : 'OFF'}
          </span>
        </div>

        <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden border border-purple-500/45 bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={SAMPLE_CAMERA_PHOTO}
            alt="Post Processing Preview"
            style={{ filter: previewFilterCss }}
            className="w-full h-full object-cover transition-all duration-300"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-1.5 flex flex-wrap gap-1">
            {pp.beautyEnabled && (
              <span className="px-1.5 py-0.5 rounded bg-purple-600/75 text-[5.5px] font-bold text-white">
                Beauty {pp.beautySmoothness}%
              </span>
            )}
            {pp.filtersEnabled && (
              <span className="px-1.5 py-0.5 rounded bg-pink-600/75 text-[5.5px] font-bold text-white">
                {pp.activeFilter}
              </span>
            )}
            {pp.postProcEnabled && (
              <span className="px-1.5 py-0.5 rounded bg-blue-600/75 text-[5.5px] font-bold text-white truncate max-w-[110px]">
                {dropletShort}
              </span>
            )}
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
          <span className="font-bold tracking-wider text-purple-300 flex items-center gap-1">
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
        <span className="text-[10px] font-extrabold tracking-widest text-white uppercase">
          {eventTitle || 'ARTBOOTH'}
        </span>
        <span className="text-[8px] text-zinc-300 tracking-wider uppercase">
          {selectedNode?.label || 'PREVIEW'}
        </span>
        <span className="mt-1 px-2.5 py-1 rounded bg-gradient-to-r from-[#c654ab] via-[#a753d8] to-[#8d52fd] text-[7px] font-bold tracking-wider uppercase text-white shadow-sm">
          {selectedNode?.subtitle || 'NODE'}
        </span>
      </div>
    </div>
  );
}
