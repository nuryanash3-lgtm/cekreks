'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import NextImage from 'next/image';
import { useParams } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  Settings,
  ArrowRight,
  TriangleAlert,
  Wand2,
  Camera,
  Upload,
  Maximize,
  Minimize,
  Sliders,
  Sparkles,
  GitBranch,
  LayoutDashboard,
  Loader2,
  Check,
  Layers,
  Unplug,
  RefreshCw,
  LockKeyhole,
  ShieldCheck,
  Eye,
  EyeOff,
  Delete,
} from 'lucide-react';
import {
  DEFAULT_EVENT_IDENTITY_CONFIG,
  DEFAULT_EVENT_OUTPUT_CONFIG,
  DEFAULT_GUEST_DOWNLOAD_CONFIG,
  DEFAULT_PRINT_SETTINGS_CONFIG,
  DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  type EventConceptsApiResponse,
  type EventIdentityConfig,
  type EventOutputConfig,
  type EventSettingsApiResponse,
  type GuestDownloadConfig,
  type LogoPositionType,
  type OutputOverlayTemplateItem,
  type OverlayPhotoSlot,
  type PrintSettingsConfig,
  type ScreenKonvensionalConfig,
} from '@/lib/event-settings-types';
import {
  detectOverlayPhotoSlots,
  parseOverlayDimensions,
} from '@/lib/overlay-slot-detector';
import {
  type ConceptSelectionNodeSettings,
  DEFAULT_FLOW_EDGES,
  DEFAULT_FLOW_NODES,
  type FlowEdge,
  type FlowNode,
  type InteractiveFlowApiResponse,
  analyzeFlowConnections,
  normalizeConceptSelectionSettings,
  normalizePostProcessingSettings,
  resolveNextExecutableNode,
  resolveStartNode,
} from '@/lib/interactive-flow-types';
import {
  buildPostProcessingPreviewFilterCss,
  notifyPostProcessingTriggerWebhook,
  processImageWithPostProcessing,
} from '@/lib/post-processing-engine';
import {
  getJustifyAlignClass,
  getLaunchButtonRadius,
  getLaunchButtonSizeClasses,
  getLaunchButtonWidthClasses,
  getLaunchFontFamily,
  hexToRgba,
} from '@/lib/launch-ui-helpers';
import ScreenKonvensionalRunner from '@/components/event/kiosk/ScreenKonvensionalRunner';
import ResultScreenView from '@/components/event/kiosk/ResultScreenView';
import GalleryScreenView from '@/components/event/kiosk/GalleryScreenView';
import CombinedCameraDropdown from '@/components/event/kiosk/CombinedCameraDropdown';
import DslrAgentModal from '@/components/event/kiosk/DslrAgentModal';
import {
  compositeOutputImage,
  type EventGalleryApiResponse,
  type GalleryPhotoItem,
} from '@/lib/booth-composite';
import { deleteAgentPhoto } from '@/lib/camera/agent-client';
import { saveGalleryResultViaPresignedR2 } from '@/lib/client-media-upload';
import { loadAgentConnectionConfig } from '@/lib/camera/types';
import { useCameraController } from '@/lib/camera/use-camera-controller';

// --- TYPES & INTERFACES ---
export interface ConceptItem {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  styleFilter: string;
  cssFilterClass: string;
}

  // --- DATA KONSEP DEFAULT ---
const DEFAULT_CONCEPTS: ConceptItem[] = [
  {
    id: 'portrait-monochrome',
    title: 'PORTRAIT MONOCHROME',
    subtitle: 'CLASSIC BLACK & WHITE AI',
    image:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80',
    styleFilter: 'grayscale(100%) contrast(115%)',
    cssFilterClass: 'grayscale contrast-125',
  },
  {
    id: 'koran-jadul',
    title: 'KORAN JADUL',
    subtitle: 'VINTAGE NEWSPAPER STYLE',
    image:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80',
    styleFilter: 'sepia(85%) contrast(120%) brightness(95%)',
    cssFilterClass: 'sepia contrast-125 brightness-95',
  },
  {
    id: 'school-photobook',
    title: 'SCHOOL PHOTOBOOK',
    subtitle: 'YEARBOOK ACADEMIC VIBES',
    image:
      'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=600&q=80',
    styleFilter: 'contrast(115%) saturate(110%) brightness(105%)',
    cssFilterClass: 'contrast-110 saturate-110 brightness-105',
  },
  {
    id: 'paint-brush',
    title: 'PAINT BRUSH',
    subtitle: 'ARTISTIC CANVAS AI',
    image:
      'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=600&q=80',
    styleFilter: 'saturate(180%) contrast(110%)',
    cssFilterClass: 'saturate-150 contrast-110',
  },
  {
    id: 'cyberpunk-neon',
    title: 'CYBERPUNK NEON',
    subtitle: 'FUTURISTIC GLOW',
    image:
      'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=600&q=80',
    styleFilter: 'hue-rotate(280deg) saturate(160%) contrast(120%)',
    cssFilterClass: 'hue-rotate-[280deg] saturate-150 contrast-125',
  },
];

export default function PhotoboothLaunchingPage() {
  const { kode } = useParams<{ kode: string }>();

  // --- STATE DATA EVENT & SETTINGS ---
  const [isLoadingKiosk, setIsLoadingKiosk] = useState<boolean>(() => Boolean(kode));
  const [eventTitle, setEventTitle] = useState('Memuat event...');
  const [eventDescription, setEventDescription] = useState<string | null>(null);
  const [identityConfig, setIdentityConfig] = useState<EventIdentityConfig | null>(null);
  const [outputConfig, setOutputConfig] = useState<EventOutputConfig>(
    DEFAULT_EVENT_OUTPUT_CONFIG
  );
  const [screenConfig, setScreenConfig] = useState<ScreenKonvensionalConfig>(
    DEFAULT_SCREEN_KONVENSIONAL_CONFIG
  );
  const [guestConfig, setGuestConfig] = useState<GuestDownloadConfig>(
    DEFAULT_GUEST_DOWNLOAD_CONFIG
  );
  const [printConfig, setPrintConfig] = useState<PrintSettingsConfig>(
    DEFAULT_PRINT_SETTINGS_CONFIG
  );
  const [bgMediaError, setBgMediaError] = useState<boolean>(false);
  const [securityPinRequired, setSecurityPinRequired] = useState<boolean>(false);
  const [isPinUnlocked, setIsPinUnlocked] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>('');
  const [showPinInput, setShowPinInput] = useState<boolean>(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [isVerifyingPin, setIsVerifyingPin] = useState<boolean>(false);

  // --- STATE INTERACTIVE FLOW RUNNER ---
  const [flowNodes, setFlowNodes] = useState<FlowNode[]>(DEFAULT_FLOW_NODES);
  const [flowEdges, setFlowEdges] = useState<FlowEdge[]>(DEFAULT_FLOW_EDGES);
  const [activeNodeId, setActiveNodeId] = useState<string | null>('node-1');
  const [nodeHistory, setNodeHistory] = useState<string[]>([]);
  const [isGalleryOverlayOpen, setIsGalleryOverlayOpen] = useState<boolean>(false);

  // --- STATE HEADER UI ---
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isSettingsMenuOpen, setIsSettingsMenuOpen] = useState<boolean>(false);

  // --- STATE CONCEPTS & TEMPLATE SELECTION ---
  const [concepts, setConcepts] = useState<ConceptItem[]>(DEFAULT_CONCEPTS);
  const [activeConceptIndex, setActiveConceptIndex] = useState<number>(0);
  const [activeTemplateIndex, setActiveTemplateIndex] = useState<number>(0);
  const [selectedTemplateOverlay, setSelectedTemplateOverlay] =
    useState<OutputOverlayTemplateItem | null>(null);
  const [detectedTemplateSlotsMap, setDetectedTemplateSlotsMap] = useState<
    Record<string, OverlayPhotoSlot[]>
  >({});
  const [templateScanErrors, setTemplateScanErrors] = useState<
    Record<string, string>
  >({});
  const [templateSelectionWarning, setTemplateSelectionWarning] = useState<
    string | null
  >(null);
  const [isConfirmingTemplate, setIsConfirmingTemplate] = useState<boolean>(false);

  // --- STATE KAMERA & CAPTURE ---
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isFlashing, setIsFlashing] = useState<boolean>(false);
  const [isCapturingPhoto, setIsCapturingPhoto] = useState<boolean>(false);
  const [dslrCaptureError, setDslrCaptureError] = useState<string | null>(null);
  const [isDslrModalOpen, setIsDslrModalOpen] = useState<boolean>(false);
  const [capturedImageData, setCapturedImageData] = useState<string | null>(null);
  const [pendingAgentPhotoIds, setPendingAgentPhotoIds] = useState<string[]>([]);

  // --- STATE AI PROCESSING, POST PROCESSING & RESULT ---
  const [pendingSourceImage, setPendingSourceImage] = useState<string | null>(null);
  const [pendingCaptureMode, setPendingCaptureMode] = useState<'ai' | 'konvensional'>('ai');
  const [originalCapturePhotoUrl, setOriginalCapturePhotoUrl] = useState<string | null>(null);
  const [aiProgress, setAiProgress] = useState<number>(0);
  const [postProcProgress, setPostProcProgress] = useState<number>(0);
  const [postProcStageText, setPostProcStageText] = useState<string>('Menyiapkan editing otomatis...');
  const [resultPhotoUrl, setResultPhotoUrl] = useState<string | null>(null);
  const [resultCapturedShots, setResultCapturedShots] = useState<string[]>([]);
  const [resultRegenCount, setResultRegenCount] = useState<number>(0);
  const [activeResultSessionId, setActiveResultSessionId] = useState<string | null>(null);
  const [savedResultCloudUrl, setSavedResultCloudUrl] = useState<string | null>(null);
  const [isConceptExiting, setIsConceptExiting] = useState<boolean>(false);

  // --- STATE GALERI (DATABASE) ---
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhotoItem[]>([]);
  const [isLoadingGallery, setIsLoadingGallery] = useState<boolean>(true);
  const [isGalleryPreviewOpen, setIsGalleryPreviewOpen] = useState<boolean>(false);
  const [gallerySaveStatus, setGallerySaveStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [gallerySaveError, setGallerySaveError] = useState<string | null>(null);

  // --- REFS ---
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const dslrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const countdownTimerRef = useRef<NodeJS.Timeout | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);
  const flowSessionSeqRef = useRef<number>(0);
  const lastSaveParamsRef = useRef<{
    resultImageUrl: string;
    shots?: string[];
    originalImageUrl?: string | null;
    conceptId?: string | null;
    conceptTitle: string;
    sessionId?: string | null;
    renderDurationMs?: number;
    includeOverlay?: boolean;
    agentPhotoIds?: string[];
  } | null>(null);

  const safeConcepts = concepts.length > 0 ? concepts : DEFAULT_CONCEPTS;
  const activeConcept =
    safeConcepts[activeConceptIndex % safeConcepts.length] ?? safeConcepts[0];

  const starredTemplates = outputConfig.customOverlays.filter((item) =>
    Boolean(item.favorite)
  );
  const activeTemplate =
    starredTemplates.length > 0
      ? starredTemplates[activeTemplateIndex % starredTemplates.length] ??
        starredTemplates[0]
      : null;

  const getResolvedTemplateSlots = useCallback(
    (tpl: OutputOverlayTemplateItem | null | undefined): OverlayPhotoSlot[] | undefined => {
      if (!tpl) return undefined;
      if (Array.isArray(tpl.photoSlots)) return tpl.photoSlots;
      return detectedTemplateSlotsMap[tpl.url];
    },
    [detectedTemplateSlotsMap]
  );

  // Auto-detect transparent photo slots for templates that have not been scanned yet
  useEffect(() => {
    if (!kode) return;
    const candidates: OutputOverlayTemplateItem[] = [
      ...starredTemplates,
      ...outputConfig.customOverlays.filter((item) => item.url === outputConfig.overlayUrl),
    ];
    const pending = candidates.filter(
      (item, idx, arr) =>
        Boolean(item.url) &&
        item.photoSlots === undefined &&
        detectedTemplateSlotsMap[item.url] === undefined &&
        !templateScanErrors[item.url] &&
        arr.findIndex((x) => x.url === item.url) === idx
    );
    if (pending.length === 0) return;

    let cancelled = false;
    void (async () => {
      for (const item of pending) {
        if (cancelled) return;
        try {
          const res = await detectOverlayPhotoSlots({
            imageUrl: item.url,
            eventCode: kode,
          });
          if (!cancelled) {
            setDetectedTemplateSlotsMap((prev) =>
              prev[item.url] !== undefined ? prev : { ...prev, [item.url]: res.slots }
            );
          }
        } catch (err) {
          if (!cancelled) {
            setTemplateScanErrors((prev) => ({
              ...prev,
              [item.url]:
                err instanceof Error
                  ? err.message
                  : 'Gagal memuat file PNG template.',
            }));
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    detectedTemplateSlotsMap,
    kode,
    outputConfig.customOverlays,
    outputConfig.overlayUrl,
    starredTemplates,
    templateScanErrors,
  ]);

  const effectiveOutputConfig: EventOutputConfig = useMemo(() => {
    if (selectedTemplateOverlay) {
      const resolvedSlots = getResolvedTemplateSlots(selectedTemplateOverlay);
      const parsedDims = parseOverlayDimensions(
        selectedTemplateOverlay.dimensions,
        outputConfig.outputWidth,
        outputConfig.outputHeight
      );
      return {
        ...outputConfig,
        outputWidth: parsedDims.width,
        outputHeight: parsedDims.height,
        overlayUrl: selectedTemplateOverlay.url,
        overlayName: selectedTemplateOverlay.name,
        overlayDimensions:
          selectedTemplateOverlay.dimensions || outputConfig.overlayDimensions,
        ...(resolvedSlots ? { photoSlots: resolvedSlots } : {}),
      };
    }

    const matchedActive = outputConfig.overlayUrl
      ? outputConfig.customOverlays.find((item) => item.url === outputConfig.overlayUrl)
      : undefined;
    const resolvedActiveSlots =
      getResolvedTemplateSlots(matchedActive) ?? outputConfig.photoSlots;
    const parsedActiveDims = parseOverlayDimensions(
      matchedActive?.dimensions || outputConfig.overlayDimensions,
      outputConfig.outputWidth,
      outputConfig.outputHeight
    );
    return {
      ...outputConfig,
      outputWidth: parsedActiveDims.width,
      outputHeight: parsedActiveDims.height,
      ...(resolvedActiveSlots ? { photoSlots: resolvedActiveSlots } : {}),
    };
  }, [getResolvedTemplateSlots, outputConfig, selectedTemplateOverlay]);

  const activeNode =
    flowNodes.find((n) => n.id === activeNodeId) ?? null;

  const flowConnectionReport = useMemo(
    () => analyzeFlowConnections(flowNodes, flowEdges),
    [flowNodes, flowEdges]
  );
  const hasUnconnectedFlowNodes =
    !isLoadingKiosk && flowConnectionReport.hasUnconnectedNodes;
  const isLockedByPin =
    !isLoadingKiosk && securityPinRequired && !isPinUnlocked;

  useEffect(() => {
    if (!kode) {
      return;
    }

    let cancelled = false;

    async function loadKioskData() {
      setIsLoadingKiosk(true);
      setIsLoadingGallery(true);
      try {
        const [settingsRes, flowRes, conceptsRes, galleryRes] = await Promise.all([
          fetch(`/api/events/${encodeURIComponent(kode)}/settings`, {
            cache: 'no-store',
          }),
          fetch(`/api/events/${encodeURIComponent(kode)}/interactive-flow`, {
            cache: 'no-store',
          }),
          fetch(`/api/events/${encodeURIComponent(kode)}/concepts`, {
            cache: 'no-store',
          }),
          fetch(`/api/events/${encodeURIComponent(kode)}/gallery`, {
            cache: 'no-store',
          }),
        ]);

        const settingsData = (await settingsRes.json().catch(() => null)) as
          | EventSettingsApiResponse
          | null;
        const flowData = (await flowRes.json().catch(() => null)) as
          | InteractiveFlowApiResponse
          | null;
        const conceptsData = (await conceptsRes.json().catch(() => null)) as
          | EventConceptsApiResponse
          | null;
        const galleryData = (await galleryRes.json().catch(() => null)) as
          | EventGalleryApiResponse
          | null;

        if (cancelled) return;

        if (galleryRes.ok && galleryData?.ok && Array.isArray(galleryData.items)) {
          setGalleryPhotos(galleryData.items);
        }

        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          if (params.get('gallery') === '1') {
            setIsGalleryOverlayOpen(true);
          }
        }

        if (!settingsRes.ok || !settingsData?.ok || !settingsData.event?.title) {
          setEventTitle('Event tidak ditemukan');
          setEventDescription(null);
          setIdentityConfig(null);
          setSecurityPinRequired(false);
          setIsPinUnlocked(true);
        } else {
          setEventTitle(settingsData.event.title);
          setEventDescription(settingsData.event.description ?? null);
          setBgMediaError(false);
          setIdentityConfig(settingsData.settings?.identityConfig ?? null);
          const requiresPin = Boolean(
            settingsData.securityPinRequired ??
              (settingsData.settings?.identityConfig?.securityPinEnabled &&
                Boolean(settingsData.settings?.identityConfig?.securityPin))
          );
          setSecurityPinRequired(requiresPin);
          setIsPinUnlocked(!requiresPin);
          setPinInput('');
          setPinError(null);
          if (settingsData.settings?.outputConfig) {
            setOutputConfig(settingsData.settings.outputConfig);
          }
          if (settingsData.settings?.screenEditorConfig) {
            setScreenConfig(settingsData.settings.screenEditorConfig);
          }
          if (settingsData.settings?.guestDownloadConfig) {
            setGuestConfig(settingsData.settings.guestDownloadConfig);
          }
          if (settingsData.settings?.printConfig) {
            setPrintConfig(settingsData.settings.printConfig);
          }
        }

        const loadedConceptCount =
          conceptsRes.ok &&
          conceptsData?.ok &&
          conceptsData.hasSavedConcepts &&
          Array.isArray(conceptsData.concepts)
            ? conceptsData.concepts.filter((c) => c.isActive).length
            : DEFAULT_CONCEPTS.length;

        if (flowRes.ok && flowData?.ok && flowData.flow) {
          const loadedNodes = flowData.flow.nodes;
          const loadedEdges = flowData.flow.edges;
          setFlowNodes(loadedNodes);
          setFlowEdges(loadedEdges);
          let start = resolveStartNode(loadedNodes, loadedEdges);
          if (
            start?.type === 'CONCEPT_SELECTION' &&
            normalizeConceptSelectionSettings(start.settings).autoRandom
          ) {
            const count = Math.max(1, loadedConceptCount);
            setActiveConceptIndex(Math.floor(Math.random() * count));
            start =
              resolveNextExecutableNode(start.id, loadedNodes, loadedEdges) ?? start;
          }
          setActiveNodeId(start?.id ?? null);
          setNodeHistory([]);
        } else {
          const start = resolveStartNode(DEFAULT_FLOW_NODES, DEFAULT_FLOW_EDGES);
          setActiveNodeId(start?.id ?? null);
        }

        if (
          conceptsRes.ok &&
          conceptsData?.ok &&
          conceptsData.hasSavedConcepts &&
          Array.isArray(conceptsData.concepts)
        ) {
          const activeList = conceptsData.concepts.filter((c) => c.isActive);
          if (activeList.length > 0) {
            setConcepts(
              activeList.map((c) => ({
                id: c.id,
                title: c.title,
                subtitle: c.subtitle || c.conceptType || 'AI CONCEPT',
                image: c.thumbnailUrl,
                styleFilter: c.styleFilter || 'none',
                cssFilterClass: '',
              }))
            );
            setActiveConceptIndex(0);
          }
        }
      } catch (error) {
        if (!cancelled) {
          console.error('Gagal memuat data event dari server', error);
          setEventTitle('Event tidak ditemukan');
          setEventDescription(null);
          setIdentityConfig(null);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingKiosk(false);
          setIsLoadingGallery(false);
        }
      }
    }

    void loadKioskData();

    return () => {
      cancelled = true;
    };
  }, [kode]);

  // --- FULLSCREEN LISTENER ---
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // --- TUTUP MENU PENGATURAN SAAT KLIK DI LUAR / ESCAPE ---
  useEffect(() => {
    if (!isSettingsMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        settingsMenuRef.current &&
        !settingsMenuRef.current.contains(event.target as Node)
      ) {
        setIsSettingsMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSettingsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSettingsMenuOpen]);

  const toggleFullScreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.warn('Fullscreen request failed:', err);
    }
  };

  // --- CLEANUP TIMERS & CAMERA ---
  const clearCountdownInterval = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const clearCountdownTimer = useCallback(() => {
    clearCountdownInterval();
    setCountdown(null);
  }, [clearCountdownInterval]);

  const isCameraCaptureActive =
    !isLockedByPin &&
    !hasUnconnectedFlowNodes &&
    !isGalleryOverlayOpen &&
    activeNode?.type === 'CAMERA_CAPTURE';

  const captureCamera = useCameraController({
    enabled: isCameraCaptureActive && !capturedImageData,
    initialWebcamId: screenConfig.cameraSourceId,
    videoRef,
    canvasRef: dslrCanvasRef,
    mirror: true,
    cropLive: true,
  });

  const stopCamera = useCallback(() => {
    captureCamera.stopPreview();
  }, [captureCamera]);

  // --- EFEK LIFECYCLE TIMER UNTUK CAMERA_CAPTURE ---
  useEffect(() => {
    if (!isCameraCaptureActive) {
      clearCountdownInterval();
    }
    return () => {
      clearCountdownInterval();
    };
  }, [isCameraCaptureActive, clearCountdownInterval]);

  // --- FLOW NAVIGATION HELPERS ---
  const resetFlowToStart = useCallback(() => {
    setIsSettingsMenuOpen(false);
    setIsGalleryOverlayOpen(false);
    setIsGalleryPreviewOpen(false);
    setIsConceptExiting(false);
    stopCamera();
    clearCountdownTimer();
    setDslrCaptureError(null);
    setCapturedImageData(null);
    setPendingAgentPhotoIds([]);
    setPendingSourceImage(null);
    setPendingCaptureMode('ai');
    setOriginalCapturePhotoUrl(null);
    setResultPhotoUrl(null);
    setResultCapturedShots([]);
    setResultRegenCount(0);
    setActiveResultSessionId(null);
    setSavedResultCloudUrl(null);
    flowSessionSeqRef.current += 1;
    setGallerySaveStatus('idle');
    setGallerySaveError(null);
    lastSaveParamsRef.current = null;
    setSelectedTemplateOverlay(null);
    setActiveTemplateIndex(0);
    setAiProgress(0);
    setPostProcProgress(0);
    setPostProcStageText('Menyiapkan editing otomatis...');
    let start = resolveStartNode(flowNodes, flowEdges);
    if (
      start?.type === 'CONCEPT_SELECTION' &&
      normalizeConceptSelectionSettings(start.settings).autoRandom
    ) {
      setActiveConceptIndex(Math.floor(Math.random() * safeConcepts.length));
      start = resolveNextExecutableNode(start.id, flowNodes, flowEdges) ?? start;
    }
    setActiveNodeId(start?.id ?? null);
    setNodeHistory([]);
  }, [flowNodes, flowEdges, safeConcepts.length, stopCamera, clearCountdownTimer]);

  const navigateToNode = useCallback(
    (targetNodeId: string, pushCurrentToHistory = true) => {
      setIsSettingsMenuOpen(false);
      setIsGalleryOverlayOpen(false);
      setIsGalleryPreviewOpen(false);
      setIsConceptExiting(false);
      if (activeNode?.type === 'CAMERA_CAPTURE') {
        stopCamera();
        clearCountdownTimer();
        setDslrCaptureError(null);
      }

      let resolvedTarget = flowNodes.find((n) => n.id === targetNodeId) ?? null;

      // Auto Random Select: pick a random concept & skip Concept Selection node
      if (
        resolvedTarget?.type === 'CONCEPT_SELECTION' &&
        normalizeConceptSelectionSettings(resolvedTarget.settings).autoRandom
      ) {
        setActiveConceptIndex(Math.floor(Math.random() * safeConcepts.length));
        const skippedNext = resolveNextExecutableNode(
          resolvedTarget.id,
          flowNodes,
          flowEdges
        );
        if (skippedNext) {
          resolvedTarget = skippedNext;
        }
      }

      if (pushCurrentToHistory && activeNodeId) {
        setNodeHistory((prev) => [...prev, activeNodeId]);
      }
      if (resolvedTarget?.type === 'AI_PROCESSING') {
        setAiProgress(5);
      }
      if (resolvedTarget?.type === 'POST_PROCESSING') {
        setPostProcProgress(5);
        setPostProcStageText('Menyiapkan editing otomatis...');
      }
      setActiveNodeId(resolvedTarget?.id ?? targetNodeId);
    },
    [
      activeNode?.type,
      activeNodeId,
      flowNodes,
      flowEdges,
      safeConcepts.length,
      stopCamera,
      clearCountdownTimer,
    ]
  );

  const advanceFromCurrentNode = useCallback(() => {
    if (!activeNodeId) {
      resetFlowToStart();
      return;
    }
    const nextNode = resolveNextExecutableNode(activeNodeId, flowNodes, flowEdges);
    if (nextNode) {
      navigateToNode(nextNode.id, true);
    } else {
      resetFlowToStart();
    }
  }, [activeNodeId, flowNodes, flowEdges, navigateToNode, resetFlowToStart]);

  const handleGoBack = () => {
    setIsSettingsMenuOpen(false);
    if (isGalleryOverlayOpen) {
      setIsGalleryOverlayOpen(false);
      setIsGalleryPreviewOpen(false);
      return;
    }
    if (activeNode?.type === 'CAMERA_CAPTURE') {
      setCapturedImageData(null);
    }
    if (nodeHistory.length > 0) {
      const prevId = nodeHistory[nodeHistory.length - 1];
      setNodeHistory((prev) => prev.slice(0, -1));
      setActiveNodeId(prevId);
    } else {
      resetFlowToStart();
    }
  };

  const openGalleryView = () => {
    setIsSettingsMenuOpen(false);
    const galleryNode = flowNodes.find((n) => n.type === 'GALLERY_SCREEN');
    if (galleryNode && galleryNode.id !== activeNodeId) {
      navigateToNode(galleryNode.id, true);
    } else {
      setIsGalleryOverlayOpen(true);
    }
  };

  // --- HANDLER CAROUSEL ---
  const handlePrevConcept = () => {
    setActiveConceptIndex((prev) => (prev - 1 + safeConcepts.length) % safeConcepts.length);
  };

  const handleNextConcept = () => {
    setActiveConceptIndex((prev) => (prev + 1) % safeConcepts.length);
  };

  // --- HANDLER CAPTURE & SNAPSHOT ---
  const takePhoto = useCallback(async () => {
    setIsCapturingPhoto(true);
    setDslrCaptureError(null);
    setIsFlashing(true);
    setTimeout(() => setIsFlashing(false), 400);

    try {
      const result = await captureCamera.captureFromActiveSource();
      const objectUrl = URL.createObjectURL(result.blob);
      setCapturedImageData(objectUrl);
      setPendingAgentPhotoIds(result.photoId ? [result.photoId] : []);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengambil foto dari kamera.';
      setDslrCaptureError(msg);
    } finally {
      setIsCapturingPhoto(false);
    }
  }, [captureCamera]);

  const triggerCaptureSequence = () => {
    if (countdown !== null || isCapturingPhoto) return;
    setDslrCaptureError(null);
    let count = 3;
    setCountdown(count);

    countdownTimerRef.current = setInterval(() => {
      count -= 1;
      if (count > 0) {
        setCountdown(count);
      } else {
        clearCountdownTimer();
        void takePhoto();
      }
    }, 1000);
  };

  const handleRetakePhoto = () => {
    setCapturedImageData(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === 'string') {
        setCapturedImageData(event.target.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // --- APPLY CONCEPT FILTER HELPER ---
  const applyConceptFilterToCanvas = useCallback(
    async (baseImageUrl: string, filterCss: string): Promise<string> => {
      if (!filterCss || filterCss === 'none') {
        return baseImageUrl;
      }
      return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const offCanvas = document.createElement('canvas');
          offCanvas.width = img.width;
          offCanvas.height = img.height;
          const ctx = offCanvas.getContext('2d');
          if (ctx) {
            ctx.filter = filterCss;
            ctx.drawImage(img, 0, 0, img.width, img.height);
            try {
              resolve(offCanvas.toDataURL('image/png'));
            } catch {
              resolve(baseImageUrl);
            }
          } else {
            resolve(baseImageUrl);
          }
        };
        img.onerror = () => resolve(baseImageUrl);
        img.src = baseImageUrl;
      });
    },
    []
  );

  // --- SAVE BOOTH RESULT TO DATABASE & CLOUDFLARE R2 ---
  const saveBoothResultToDb = useCallback(
    async (params: {
      resultImageUrl: string;
      shots?: string[];
      originalImageUrl?: string | null;
      conceptId?: string | null;
      conceptTitle: string;
      sessionId?: string | null;
      renderDurationMs?: number;
      includeOverlay?: boolean;
      agentPhotoIds?: string[];
    }): Promise<GalleryPhotoItem | null> => {
      if (!kode) return null;
      const {
        resultImageUrl,
        shots,
        originalImageUrl = null,
        conceptId = null,
        conceptTitle,
        sessionId = null,
        renderDurationMs,
        includeOverlay = true,
        agentPhotoIds,
      } = params;

      lastSaveParamsRef.current = params;
      const currentFlowSeq = flowSessionSeqRef.current;
      setGallerySaveStatus('saving');
      setGallerySaveError(null);

      let uploadableResult = resultImageUrl;
      try {
        uploadableResult = await compositeOutputImage({
          eventCode: kode,
          sourceUrl: resultImageUrl,
          shots,
          outputConfig: effectiveOutputConfig,
          format: 'JPG',
          includeOverlay,
          quality: 0.9,
        });
      } catch (err) {
        console.warn('Composite before DB save fell back to raw image:', err);
      }

      try {
        const data = await saveGalleryResultViaPresignedR2({
          eventCode: kode,
          resultImageUrl: uploadableResult,
          originalImageUrl,
          sessionId,
          conceptId,
          conceptTitle,
          aiModelUsed: conceptTitle,
          renderDurationMs,
        });

        const savedItem = data.item;
        if (!savedItem) {
          throw new Error(data.error || 'Gagal menyimpan hasil foto ke galeri.');
        }

        if (agentPhotoIds && agentPhotoIds.length > 0) {
          const cfg = loadAgentConnectionConfig();
          if (cfg.autoCleanupPhotos && cfg.token) {
            void Promise.all(
              agentPhotoIds.map((id) =>
                deleteAgentPhoto(cfg.agentUrl, cfg.token, id)
              )
            );
          }
        }

        setGalleryPhotos((prev) => {
          const rest = prev
            .filter(
              (item) =>
                item.id !== savedItem.id &&
                item.sessionId !== savedItem.sessionId
            )
            .map((item) => ({ ...item, featured: false }));
          return [{ ...savedItem, featured: true }, ...rest];
        });

        if (flowSessionSeqRef.current === currentFlowSeq) {
          setActiveResultSessionId(savedItem.sessionId);
          setSavedResultCloudUrl(savedItem.aiImage);
          setGallerySaveStatus('saved');
          setGallerySaveError(null);
        }
        return savedItem;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan hasil foto ke galeri.';
        console.error('Error saving booth result to DB:', err);
        if (flowSessionSeqRef.current === currentFlowSeq) {
          setGallerySaveStatus('error');
          setGallerySaveError(message);
        }
        return null;
      }
    },
    [kode, effectiveOutputConfig]
  );

  const retryLastBoothSave = useCallback(() => {
    const lastParams = lastSaveParamsRef.current;
    if (!lastParams || gallerySaveStatus === 'saving') return;
    void saveBoothResultToDb(lastParams);
  }, [gallerySaveStatus, saveBoothResultToDb]);

  // --- AI PROCESSING NODE EFFECT (Loading Bar + Persentase Default) ---
  const isAiProcessingActive =
    !isLockedByPin &&
    !hasUnconnectedFlowNodes &&
    !isGalleryOverlayOpen &&
    activeNode?.type === 'AI_PROCESSING';

  useEffect(() => {
    if (!isAiProcessingActive || !activeNodeId) return;

    let cancelled = false;
    const startedAt = Date.now();

    const progressTimer = setInterval(() => {
      setAiProgress((prev) => (prev < 92 ? Math.min(92, prev + 7) : prev));
    }, 150);

    async function runProcessing() {
      const sourceImage = pendingSourceImage || activeConcept.image;
      const processedImageUrl = await applyConceptFilterToCanvas(
        sourceImage,
        activeConcept.styleFilter
      );

      await new Promise((resolve) => setTimeout(resolve, 2100));
      if (cancelled) return;

      clearInterval(progressTimer);
      setAiProgress(100);

      setResultPhotoUrl(processedImageUrl);
      setResultCapturedShots((prev) =>
        prev.length > 0 ? prev : [processedImageUrl]
      );
      setCapturedImageData(null);

      const nextNode = resolveNextExecutableNode(
        activeNodeId!,
        flowNodes,
        flowEdges
      );

      if (nextNode?.type === 'POST_PROCESSING') {
        setPendingSourceImage(processedImageUrl);
        setPendingCaptureMode('ai');
        navigateToNode(nextNode.id, false);
        return;
      }

      // Persist finished AI session & media to DB + R2
      void saveBoothResultToDb({
        resultImageUrl: processedImageUrl,
        originalImageUrl: originalCapturePhotoUrl || sourceImage,
        conceptId: activeConcept.id,
        conceptTitle: activeConcept.title,
        renderDurationMs: Date.now() - startedAt,
        agentPhotoIds: pendingAgentPhotoIds,
      });

      await new Promise((resolve) => setTimeout(resolve, 250));
      if (cancelled) return;

      if (nextNode) {
        navigateToNode(nextNode.id, false);
      } else {
        resetFlowToStart();
      }
    }

    void runProcessing();

    return () => {
      cancelled = true;
      clearInterval(progressTimer);
    };
  }, [
    isAiProcessingActive,
    activeNodeId,
    pendingSourceImage,
    originalCapturePhotoUrl,
    pendingAgentPhotoIds,
    activeConcept,
    applyConceptFilterToCanvas,
    saveBoothResultToDb,
    flowNodes,
    flowEdges,
    navigateToNode,
    resetFlowToStart,
  ]);

  // --- POST PROCESSING NODE EFFECT (Auto Editing langsung di Webapp) ---
  const isPostProcessingActive =
    !isLockedByPin &&
    !hasUnconnectedFlowNodes &&
    !isGalleryOverlayOpen &&
    activeNode?.type === 'POST_PROCESSING';

  useEffect(() => {
    if (!isPostProcessingActive || !activeNodeId || !activeNode) return;

    let cancelled = false;
    const startedAt = Date.now();
    const ppSettings = normalizePostProcessingSettings(activeNode.settings);

    const progressTimer = setInterval(() => {
      setPostProcProgress((prev) => (prev < 92 ? Math.min(92, prev + 8) : prev));
    }, 130);

    async function runPostProcessing() {
      const primarySource =
        pendingSourceImage || resultPhotoUrl || activeConcept.image;
      const sourceShots =
        resultCapturedShots.length > 0 ? resultCapturedShots : [primarySource];

      setPostProcStageText(
        ppSettings.beautyEnabled
          ? `1/3 Menerapkan Beauty Filter (${ppSettings.beautySmoothness}%)...`
          : '1/3 Menyiapkan pipeline editing...'
      );

      const processedPrimary = await processImageWithPostProcessing(
        primarySource,
        ppSettings
      );
      if (cancelled) return;

      setPostProcStageText(
        ppSettings.filtersEnabled
          ? `2/3 Menerapkan Filter: ${ppSettings.activeFilter}...`
          : '2/3 Menyesuaikan warna & pencahayaan...'
      );

      const processedShots =
        sourceShots.length === 1 && sourceShots[0] === primarySource
          ? [processedPrimary]
          : await Promise.all(
              sourceShots.map((shot) =>
                processImageWithPostProcessing(shot, ppSettings)
              )
            );
      if (cancelled) return;

      setPostProcStageText(
        ppSettings.postProcEnabled
          ? '3/3 Menjalankan Auto Tone Polish Webapp...'
          : '3/3 Menyelesaikan output foto...'
      );

      notifyPostProcessingTriggerWebhook(ppSettings, kode || '');

      await new Promise((resolve) => setTimeout(resolve, 650));
      if (cancelled) return;

      clearInterval(progressTimer);
      setPostProcProgress(100);

      setResultPhotoUrl(processedPrimary);
      setResultCapturedShots(processedShots);
      setCapturedImageData(null);

      const nextNode = resolveNextExecutableNode(
        activeNodeId!,
        flowNodes,
        flowEdges
      );

      if (nextNode?.type === 'AI_PROCESSING') {
        setPendingSourceImage(processedPrimary);
        navigateToNode(nextNode.id, false);
        return;
      }

      const isKonvensionalOrigin = pendingCaptureMode === 'konvensional';
      void saveBoothResultToDb({
        resultImageUrl: processedPrimary,
        shots: processedShots,
        originalImageUrl: originalCapturePhotoUrl || primarySource,
        conceptId: isKonvensionalOrigin ? null : activeConcept.id,
        conceptTitle: isKonvensionalOrigin
          ? `KONVENSIONAL (${screenConfig.activeMode.toUpperCase()})`
          : activeConcept.title,
        renderDurationMs: Date.now() - startedAt,
        agentPhotoIds: pendingAgentPhotoIds,
      });

      await new Promise((resolve) => setTimeout(resolve, 220));
      if (cancelled) return;

      if (nextNode) {
        navigateToNode(nextNode.id, false);
      } else {
        resetFlowToStart();
      }
    }

    void runPostProcessing();

    return () => {
      cancelled = true;
      clearInterval(progressTimer);
    };
  }, [
    isPostProcessingActive,
    activeNodeId,
    activeNode,
    pendingSourceImage,
    resultPhotoUrl,
    resultCapturedShots,
    pendingCaptureMode,
    originalCapturePhotoUrl,
    pendingAgentPhotoIds,
    activeConcept,
    screenConfig.activeMode,
    kode,
    saveBoothResultToDb,
    flowNodes,
    flowEdges,
    navigateToNode,
    resetFlowToStart,
  ]);

  const handleConfirmCameraCapture = async () => {
    const sourceImage = capturedImageData || activeConcept.image;
    setOriginalCapturePhotoUrl(sourceImage);
    setPendingCaptureMode('ai');
    setResultRegenCount(0);
    setActiveResultSessionId(null);
    setSavedResultCloudUrl(null);
    flowSessionSeqRef.current += 1;
    setGallerySaveStatus('idle');
    setGallerySaveError(null);
    lastSaveParamsRef.current = null;
    const nextNode = activeNodeId
      ? resolveNextExecutableNode(activeNodeId, flowNodes, flowEdges)
      : null;

    if (
      nextNode?.type === 'AI_PROCESSING' ||
      nextNode?.type === 'POST_PROCESSING'
    ) {
      setPendingSourceImage(sourceImage);
      setResultCapturedShots([sourceImage]);
      setCapturedImageData(null);
      navigateToNode(nextNode.id, true);
      return;
    }

    const processedImageUrl = await applyConceptFilterToCanvas(
      sourceImage,
      activeConcept.styleFilter
    );
    setResultPhotoUrl(processedImageUrl);
    setResultCapturedShots([processedImageUrl]);
    setCapturedImageData(null);

    void saveBoothResultToDb({
      resultImageUrl: processedImageUrl,
      originalImageUrl: sourceImage,
      conceptId: activeConcept.id,
      conceptTitle: activeConcept.title,
      agentPhotoIds: pendingAgentPhotoIds,
    });

    if (nextNode) {
      navigateToNode(nextNode.id, true);
    } else {
      resetFlowToStart();
    }
  };

  const handleKonvensionalComplete = (
    shots: string[],
    primaryPhoto: string,
    agentPhotoIds?: string[]
  ) => {
    const nextNode = activeNodeId
      ? resolveNextExecutableNode(activeNodeId, flowNodes, flowEdges)
      : null;

    setOriginalCapturePhotoUrl(primaryPhoto);
    setPendingCaptureMode('konvensional');
    setResultRegenCount(0);
    setActiveResultSessionId(null);
    setSavedResultCloudUrl(null);
    flowSessionSeqRef.current += 1;
    setGallerySaveStatus('idle');
    setGallerySaveError(null);
    lastSaveParamsRef.current = null;
    setResultCapturedShots(shots);
    setResultPhotoUrl(primaryPhoto);
    setPendingAgentPhotoIds(agentPhotoIds ?? []);

    if (
      nextNode?.type === 'AI_PROCESSING' ||
      nextNode?.type === 'POST_PROCESSING'
    ) {
      setPendingSourceImage(primaryPhoto);
      navigateToNode(nextNode.id, true);
      return;
    }

    void saveBoothResultToDb({
      resultImageUrl: primaryPhoto,
      shots,
      originalImageUrl: primaryPhoto,
      conceptTitle: `KONVENSIONAL (${screenConfig.activeMode.toUpperCase()})`,
      agentPhotoIds,
    });

    if (nextNode) {
      navigateToNode(nextNode.id, true);
    } else {
      resetFlowToStart();
    }
  };

  const launchConfig = identityConfig ?? DEFAULT_EVENT_IDENTITY_CONFIG;
  const launchBgType = launchConfig.backgroundType;
  const launchBgValue = launchConfig.backgroundValue?.trim() ?? '';
  const launchPresetClass =
    launchBgType === 'preset' && /^tpl-[a-z0-9-]+$/i.test(launchBgValue)
      ? launchBgValue
      : null;

  const isOnLaunchScreen =
    !isLockedByPin &&
    !hasUnconnectedFlowNodes &&
    !isGalleryOverlayOpen &&
    activeNode?.type === 'LAUNCH_SCREEN';
  const showBackButton =
    !isLockedByPin &&
    !hasUnconnectedFlowNodes &&
    (isGalleryOverlayOpen || nodeHistory.length > 0);

  const renderLaunchLogo = (slot: LogoPositionType) => {
    if (
      !launchConfig.logoEnabled ||
      !launchConfig.logoUrl ||
      launchConfig.logoPos !== slot
    ) {
      return null;
    }

    const justifyClass = getJustifyAlignClass(launchConfig.logoAlign);
    const spacingClass =
      slot === 'top' ? 'mb-5' : slot === 'below-title' ? 'mt-5' : 'w-full';

    return (
      <div className={`w-full flex ${justifyClass} ${spacingClass}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={launchConfig.logoUrl}
          alt={`${eventTitle} Logo`}
          style={{
            height: `${launchConfig.logoSize}px`,
            opacity: launchConfig.logoOpacity / 100,
          }}
          className="object-contain max-w-full transition-all duration-200"
        />
      </div>
    );
  };

  const renderLaunchButtons = () => {
    if (!launchConfig.buttonsEnabled) return null;

    if (launchConfig.launchLayout === 'custom-text') {
      return (
        <button
          type="button"
          onClick={advanceFromCurrentNode}
          className="px-6 py-3 text-sm md:text-base font-tech font-bold tracking-[0.25em] text-white uppercase animate-pulse hover:text-purple-300 transition cursor-pointer"
        >
          {launchConfig.customStartText || 'TAP SCREEN TO START'}
        </button>
      );
    }

    if (launchConfig.launchLayout === 'touch-anywhere') {
      return (
        <div className="flex flex-col items-center gap-2 text-gray-200 animate-pulse pointer-events-none">
          <Sparkles className="w-7 h-7 text-purple-400" />
          <span className="text-xs font-mono tracking-[0.25em] uppercase">
            TOUCH ANYWHERE TO START
          </span>
        </div>
      );
    }

    const sizeClass = getLaunchButtonSizeClasses(launchConfig.btnSize, 'full');
    const widthClass = getLaunchButtonWidthClasses(launchConfig.btnWidth, 'full');
    const radiusStyle = getLaunchButtonRadius(launchConfig.btnShape);
    const primaryBgRgba = hexToRgba(
      launchConfig.primaryBg,
      launchConfig.primaryOpacity
    );
    const primaryGlow = launchConfig.btnGlow
      ? `0 0 24px ${hexToRgba(launchConfig.primaryBg, 0.75)}`
      : 'none';
    const secBgRgba = hexToRgba(
      launchConfig.secondaryBg,
      launchConfig.secondaryOpacity
    );

    return (
      <div
        className={`flex flex-col sm:flex-row items-center justify-center gap-4 ${
          launchConfig.btnWidth === 'full' ? 'w-full max-w-xl' : 'w-full max-w-lg'
        }`}
      >
        <button
          type="button"
          onClick={advanceFromCurrentNode}
          style={{
            backgroundColor: primaryBgRgba,
            color: launchConfig.primaryText,
            borderRadius: radiusStyle,
            border: `${launchConfig.primaryBorder}px solid rgba(255,255,255,0.25)`,
            boxShadow: primaryGlow,
          }}
          className={`${sizeClass} ${widthClass} font-tech font-bold tracking-widest uppercase transition-transform active:scale-95 hover:brightness-110 flex items-center justify-center cursor-pointer`}
        >
          {launchConfig.launchLabel || 'LAUNCH'}
        </button>

        {launchConfig.launchLayout === 'launch-gallery' &&
          launchConfig.enableGalleryBtn && (
            <button
              type="button"
              onClick={openGalleryView}
              style={{
                backgroundColor: secBgRgba,
                color: launchConfig.secondaryText,
                borderRadius: radiusStyle,
                border: '1px solid rgba(255,255,255,0.25)',
              }}
              className={`${sizeClass} ${widthClass} font-tech font-bold tracking-widest uppercase backdrop-blur-md transition-transform active:scale-95 hover:brightness-110 flex items-center justify-center cursor-pointer`}
            >
              {launchConfig.galleryLabel || 'GALLERY'}
            </button>
          )}
      </div>
    );
  };

  const openingVerticalClass =
    (launchConfig.typographyEnabled ? launchConfig.titleVPos : 'center') === 'top'
      ? 'justify-start pt-6 md:pt-10'
      : (launchConfig.typographyEnabled ? launchConfig.titleVPos : 'center') ===
          'bottom'
        ? 'justify-end pb-6 md:pb-10'
        : 'justify-center';

  const isOnConceptSelection =
    !isLockedByPin &&
    !hasUnconnectedFlowNodes &&
    !isGalleryOverlayOpen &&
    activeNode?.type === 'CONCEPT_SELECTION';
  const isOnScreenKonvensional =
    !isLockedByPin &&
    !hasUnconnectedFlowNodes &&
    !isGalleryOverlayOpen &&
    activeNode?.type === 'SCREEN_KONVENSIONAL';
  const isOnResultScreen =
    !isLockedByPin &&
    !hasUnconnectedFlowNodes &&
    !isGalleryOverlayOpen &&
    activeNode?.type === 'RESULT_SCREEN';

  const handleVerifySecurityPin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!kode || isVerifyingPin) return;

    const trimmedPin = pinInput.trim();
    if (!trimmedPin) {
      setPinError('Masukkan kode Security PIN terlebih dahulu.');
      return;
    }

    setPinError(null);
    setIsVerifyingPin(true);
    try {
      const res = await fetch(
        `/api/events/${encodeURIComponent(kode)}/verify-pin`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: trimmedPin }),
        }
      );
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        setPinError(
          data?.error || 'Kode Security PIN salah. Silakan coba lagi.'
        );
        return;
      }

      setIsPinUnlocked(true);
      setPinInput('');
      setPinError(null);
    } catch {
      setPinError('Gagal memverifikasi Security PIN. Periksa koneksi Anda.');
    } finally {
      setIsVerifyingPin(false);
    }
  };

  const conceptNodeSettings: ConceptSelectionNodeSettings =
    activeNode?.type === 'CONCEPT_SELECTION'
      ? normalizeConceptSelectionSettings(activeNode.settings)
      : normalizeConceptSelectionSettings(null);

  const handleConfirmConceptWithAnim = () => {
    if (conceptNodeSettings.animationEnabled) {
      setIsConceptExiting(true);
      setTimeout(() => {
        setIsConceptExiting(false);
        advanceFromCurrentNode();
      }, 260);
    } else {
      advanceFromCurrentNode();
    }
  };

  const handleRegenerateResult = async () => {
    const sourceImage =
      originalCapturePhotoUrl || resultPhotoUrl || activeConcept.image;
    const processed = await applyConceptFilterToCanvas(
      sourceImage,
      activeConcept.styleFilter
    );
    setResultRegenCount((prev) => prev + 1);
    setResultPhotoUrl(processed);
    setResultCapturedShots([processed]);

    void saveBoothResultToDb({
      resultImageUrl: processed,
      originalImageUrl: originalCapturePhotoUrl,
      conceptId: activeConcept.id,
      conceptTitle: activeConcept.title,
      sessionId: activeResultSessionId,
    });
  };

  const handleRegenerateFromGallery = async (
    photo: GalleryPhotoItem
  ): Promise<GalleryPhotoItem | null> => {
    const sourceImage = photo.originalImage || photo.aiImage;
    const fallbackFilters = [
      'contrast(115%) saturate(135%) brightness(104%)',
      'grayscale(100%) contrast(120%)',
      'sepia(75%) contrast(115%) brightness(96%)',
      'hue-rotate(280deg) saturate(150%) contrast(115%)',
    ];
    const nextFilterIdx = (photo.regenVariants?.length || 1) % fallbackFilters.length;
    const chosenFilter = fallbackFilters[nextFilterIdx];

    const reRendered = await compositeOutputImage({
      eventCode: kode || '',
      sourceUrl: sourceImage,
      outputConfig,
      format: 'JPG',
      includeOverlay: Boolean(photo.originalImage),
      filterCss: chosenFilter,
      quality: 0.9,
    });

    return saveBoothResultToDb({
      resultImageUrl: reRendered,
      originalImageUrl: photo.originalImage,
      conceptId: photo.conceptId ?? null,
      conceptTitle: photo.title,
      sessionId: photo.sessionId,
      includeOverlay: false,
    });
  };

  const handleDeleteFromGallery = async (
    photo: GalleryPhotoItem
  ): Promise<boolean> => {
    const removeLocally = () => {
      setGalleryPhotos((prev) => {
        const filtered = prev.filter(
          (item) => item.id !== photo.id && item.sessionId !== photo.sessionId
        );
        return filtered.map((item, idx) => ({ ...item, featured: idx === 0 }));
      });
      if (activeResultSessionId === photo.sessionId) {
        setActiveResultSessionId(null);
        setSavedResultCloudUrl(null);
      }
    };

    if (!kode || photo.sessionId.startsWith('temp-')) {
      removeLocally();
      return true;
    }

    const res = await fetch(
      `/api/events/${encodeURIComponent(kode)}/gallery?sessionId=${encodeURIComponent(photo.sessionId)}`,
      { method: 'DELETE' }
    );
    const data = (await res.json().catch(() => null)) as
      | EventGalleryApiResponse
      | null;
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Gagal menghapus foto dari galeri.');
    }

    removeLocally();
    return true;
  };

  const conceptRoundingClass =
    conceptNodeSettings.cornerRounding === 'sharp'
      ? 'rounded-none'
      : conceptNodeSettings.cornerRounding === 'round'
        ? 'rounded-md'
        : conceptNodeSettings.cornerRounding === 'pill'
          ? 'rounded-3xl'
          : 'rounded-2xl';

  const conceptAspectClass =
    conceptNodeSettings.aspectRatio === '3:4'
      ? 'aspect-[3/4]'
      : conceptNodeSettings.aspectRatio === '1:1'
        ? 'aspect-square'
        : conceptNodeSettings.aspectRatio === '9:16'
          ? 'aspect-[9/16]'
          : 'aspect-[2/3]';

  const conceptAnimInClass = conceptNodeSettings.animationEnabled
    ? conceptNodeSettings.animationIn === 'flip3d'
      ? 'cs-kiosk-flip3d'
      : conceptNodeSettings.animationIn === 'fadein'
        ? 'cs-kiosk-fadein'
        : conceptNodeSettings.animationIn === 'leftright'
          ? 'cs-kiosk-leftright'
          : 'cs-kiosk-zoomout'
    : '';

  const effectiveGridCols = Math.max(
    1,
    Math.min(conceptNodeSettings.gridColumns || 4, safeConcepts.length)
  );
  const conceptGridColsClass =
    effectiveGridCols === 1
      ? 'grid-cols-1'
      : effectiveGridCols === 2
        ? 'grid-cols-2'
        : effectiveGridCols === 3
          ? 'grid-cols-2 sm:grid-cols-3'
          : effectiveGridCols === 5
            ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
            : effectiveGridCols === 6
              ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
              : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4';
  const conceptGridMaxWidthPx =
    effectiveGridCols * (conceptNodeSettings.cardWidth || 240) +
    Math.max(0, effectiveGridCols - 1) * 20 +
    16;

  const countdownBeautyCss = useMemo(() => {
    const ppNode = flowNodes.find((n) => n.type === 'POST_PROCESSING');
    if (!ppNode) return 'none';
    const pp = normalizePostProcessingSettings(ppNode.settings);
    if (!pp.beautyEnabled || !pp.beautyApplyDuringCountdown) return 'none';
    return buildPostProcessingPreviewFilterCss({
      ...pp,
      filtersEnabled: false,
      postProcEnabled: false,
    });
  }, [flowNodes]);

  const retakeCaptureNode = [...nodeHistory]
    .reverse()
    .map((id) => flowNodes.find((n) => n.id === id))
    .find(
      (n) =>
        n?.type === 'CAMERA_CAPTURE' || n?.type === 'SCREEN_KONVENSIONAL'
    );

  return (
    <div
      className="poly-bg relative min-h-screen w-full flex flex-col justify-between select-none text-white overflow-x-hidden"
    >
      {/* BACKGROUND KHUSUS LAUNCH SCREEN (Dari Event Identity & UI) */}
      {isOnLaunchScreen && identityConfig && !bgMediaError && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 pointer-events-none overflow-hidden"
        >
          {launchPresetClass ? (
            <div className={`w-full h-full bg-cover bg-center ${launchPresetClass}`} />
          ) : launchBgType === 'image' && launchBgValue ? (
            <NextImage
              src={launchBgValue}
              alt={`${eventTitle} launch background`}
              fill
              unoptimized
              priority
              onError={() => setBgMediaError(true)}
              className="object-cover"
            />
          ) : launchBgType === 'video' && launchBgValue ? (
            <video
              key={launchBgValue}
              src={launchBgValue}
              autoPlay
              loop
              muted
              playsInline
              onError={() => setBgMediaError(true)}
              className="w-full h-full object-cover"
            />
          ) : null}
          <div
            className="absolute inset-0 bg-black transition-opacity duration-200"
            style={{ opacity: (launchConfig.backgroundDimmer ?? 40) / 100 }}
          />
        </div>
      )}

      {/* BACKGROUND KHUSUS CONCEPT SELECTION NODE */}
      {isOnConceptSelection && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 pointer-events-none overflow-hidden"
          style={
            conceptNodeSettings.bgType === 'color'
              ? { backgroundColor: conceptNodeSettings.bgColor }
              : undefined
          }
        >
          {conceptNodeSettings.bgType === 'image' &&
            conceptNodeSettings.bgImageUrl && (
              <NextImage
                src={conceptNodeSettings.bgImageUrl}
                alt="Concept selection background"
                fill
                unoptimized
                className="object-cover"
              />
            )}
          {conceptNodeSettings.bgType === 'video' &&
            conceptNodeSettings.bgVideoUrl && (
              <video
                key={conceptNodeSettings.bgVideoUrl}
                src={conceptNodeSettings.bgVideoUrl}
                autoPlay
                loop
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            )}
          <div
            className="absolute inset-0 bg-black transition-opacity duration-200"
            style={{ opacity: (conceptNodeSettings.dimmerOpacity ?? 25) / 100 }}
          />
        </div>
      )}

      {/* BACKGROUND KHUSUS RESULT SCREEN (Dari Menu Guest Download Page) */}
      {isOnResultScreen && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 z-0 pointer-events-none overflow-hidden ${
            !guestConfig.customBgUrl ? guestConfig.bgClass : ''
          }`}
        >
          {guestConfig.customBgType === 'image' && guestConfig.customBgUrl && (
            <NextImage
              src={guestConfig.customBgUrl}
              alt="Result screen background"
              fill
              unoptimized
              className="object-cover"
            />
          )}
          {guestConfig.customBgType === 'video' && guestConfig.customBgUrl && (
            <video
              key={guestConfig.customBgUrl}
              src={guestConfig.customBgUrl}
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          )}
          <div
            className="absolute inset-0 bg-black transition-opacity duration-200"
            style={{ opacity: (guestConfig.resultDimmer ?? 60) / 100 }}
          />
        </div>
      )}

      {/* GLOBAL CUSTOM STYLES FOR NEON & POLYGONAL THEME */}
      <style jsx global>{`
        .poly-bg {
          background-color: #08090d;
          background-image: radial-gradient(
              circle at 50% 50%,
              rgba(168, 85, 247, 0.15) 0%,
              transparent 60%
            ),
            radial-gradient(
              circle at 20% 80%,
              rgba(16, 185, 129, 0.08) 0%,
              transparent 40%
            ),
            linear-gradient(to bottom, rgba(5, 6, 9, 0.85), rgba(5, 6, 9, 0.95)),
            url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'><polygon points='0,0 50,30 0,60' fill='none' stroke='rgba(255,255,255,0.03)' stroke-width='1'/><polygon points='50,30 100,0 100,60' fill='none' stroke='rgba(255,255,255,0.03)' stroke-width='1'/><polygon points='0,60 50,30 100,60' fill='none' stroke='rgba(255,255,255,0.03)' stroke-width='1'/><polygon points='0,60 50,100 100,60' fill='none' stroke='rgba(255,255,255,0.03)' stroke-width='1'/></svg>");
          background-size: cover, cover, cover, 120px 120px;
        }
        .neon-text-purple {
          color: #e9d5ff;
          text-shadow: 0 0 10px rgba(168, 85, 247, 0.8),
            0 0 20px rgba(168, 85, 247, 0.4);
        }
        .neon-border-purple {
          box-shadow: 0 0 15px rgba(168, 85, 247, 0.6),
            inset 0 0 15px rgba(168, 85, 247, 0.3);
          border: 2px solid #a855f7;
        }
        .neon-btn-purple {
          background: linear-gradient(135deg, #9333ea 0%, #a855f7 100%);
          box-shadow: 0 0 20px rgba(168, 85, 247, 0.5);
          transition: all 0.3s ease;
        }
        .neon-btn-purple:hover {
          box-shadow: 0 0 30px rgba(168, 85, 247, 0.8);
          transform: translateY(-2px);
        }
        .carousel-perspective {
          perspective: 1000px;
        }
        .carousel-card {
          transition: all 0.5s cubic-bezier(0.25, 1, 0.5, 1);
          transform-style: preserve-3d;
        }
        @keyframes flashAnim {
          0% {
            opacity: 1;
          }
          100% {
            opacity: 0;
          }
        }
        @keyframes csKioskFlip3D {
          0% { opacity: 0; transform: perspective(800px) rotateY(70deg) scale(0.85); }
          100% { opacity: 1; transform: perspective(800px) rotateY(0deg) scale(1); }
        }
        @keyframes csKioskFadeIn {
          0% { opacity: 0; transform: translateY(15px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes csKioskLeftRight {
          0% { opacity: 0; transform: translateX(-30px); }
          100% { opacity: 1; transform: translateX(0); }
        }
        @keyframes csKioskZoomOut {
          0% { opacity: 0; transform: scale(1.22); }
          100% { opacity: 1; transform: scale(1); }
        }
        .cs-kiosk-flip3d { animation: csKioskFlip3D 0.5s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .cs-kiosk-fadein { animation: csKioskFadeIn 0.45s ease-out both; }
        .cs-kiosk-leftright { animation: csKioskLeftRight 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .cs-kiosk-zoomout { animation: csKioskZoomOut 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .animate-flash {
          animation: flashAnim 0.4s ease-out forwards;
        }
        ::-webkit-scrollbar {
          width: 8px;
          height: 8px;
        }
        ::-webkit-scrollbar-track {
          background: #090a0f;
        }
        ::-webkit-scrollbar-thumb {
          background: #a855f7;
          border-radius: 4px;
        }
      `}</style>

      {/* TOP HEADER NAVBAR (Disembunyikan saat Security PIN terkunci, Preview Foto Galeri terbuka, atau Screen Konvensional full-viewport aktif) */}
      {isLockedByPin || isOnScreenKonvensional ? null : !isGalleryPreviewOpen ? (
        <header className="relative w-full px-6 py-4 flex justify-between items-center z-50">
        {showBackButton ? (
          <button
            type="button"
            onClick={handleGoBack}
            className="flex items-center space-x-2 bg-black/60 hover:bg-black/90 border border-white/20 px-4 py-2 rounded-lg text-xs font-tech tracking-wider uppercase transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
            <span>BACK</span>
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center space-x-3">
          {((!isOnLaunchScreen && !isOnConceptSelection) ||
            (isOnLaunchScreen && launchConfig.enableFullscreenBtn) ||
            (isOnConceptSelection && conceptNodeSettings.showFullscreen)) && (
            <button
              type="button"
              onClick={toggleFullScreen}
              aria-label={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
              title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
              className="flex items-center gap-1.5 bg-black/60 hover:bg-black/90 border border-white/20 px-3 py-2 rounded-lg text-xs font-tech text-gray-200 hover:text-white uppercase tracking-wider transition cursor-pointer"
            >
              {isFullscreen ? (
                <>
                  <Minimize className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">EXIT FULL SCREEN</span>
                </>
              ) : (
                <>
                  <Maximize className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">FULL SCREEN</span>
                </>
              )}
            </button>
          )}

          {!isOnLaunchScreen &&
            !isGalleryOverlayOpen &&
            activeNode?.type !== 'GALLERY_SCREEN' &&
            (!isOnConceptSelection || conceptNodeSettings.showGallery) && (
            <button
              type="button"
              onClick={openGalleryView}
              className="bg-black/60 hover:bg-black/90 border border-white/20 px-4 py-2 rounded-lg text-xs font-tech tracking-wider uppercase transition cursor-pointer"
            >
              GALLERY
            </button>
          )}

          {(!isOnLaunchScreen || launchConfig.enableSettingsBtn) && (
            <div ref={settingsMenuRef} className="relative">
              <button
                type="button"
                aria-label="Settings Menu"
                aria-haspopup="menu"
                aria-expanded={isSettingsMenuOpen}
                onClick={() => setIsSettingsMenuOpen((prev) => !prev)}
                className={`bg-black/60 hover:bg-black/90 border px-2.5 py-2 rounded-lg transition cursor-pointer ${
                  isSettingsMenuOpen
                    ? 'border-purple-400 text-white shadow-[0_0_15px_rgba(168,85,247,0.4)]'
                    : 'border-white/20 text-gray-200 hover:text-white'
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>

              {isSettingsMenuOpen && (
                <div
                  role="menu"
                  aria-label="Event Navigation Settings"
                  className="absolute right-0 mt-2 w-56 rounded-xl bg-[#0d0b14]/95 backdrop-blur-md border border-purple-500/30 shadow-[0_10px_40px_rgba(0,0,0,0.75)] py-1.5 z-50"
                >
                  {kode && (
                    <>
                      <Link
                        href={`/event/${encodeURIComponent(kode)}/settings`}
                        role="menuitem"
                        onClick={() => setIsSettingsMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-tech tracking-wider text-gray-200 hover:text-white hover:bg-purple-500/20 transition"
                      >
                        <Sliders className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                        <span>Settings Event</span>
                      </Link>
                      <Link
                        href={`/event/${encodeURIComponent(kode)}/settings/concepts`}
                        role="menuitem"
                        onClick={() => setIsSettingsMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-tech tracking-wider text-gray-200 hover:text-white hover:bg-purple-500/20 transition"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                        <span>Settings Concepts</span>
                      </Link>
                      <Link
                        href={`/event/${encodeURIComponent(kode)}/settings/interactive-flow`}
                        role="menuitem"
                        onClick={() => setIsSettingsMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-tech tracking-wider text-gray-200 hover:text-white hover:bg-purple-500/20 transition"
                      >
                        <GitBranch className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                        <span>Interactive Flow</span>
                      </Link>
                      <div className="my-1 border-t border-white/10" />
                    </>
                  )}
                  <Link
                    href="/event"
                    role="menuitem"
                    onClick={() => setIsSettingsMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-tech tracking-wider text-gray-200 hover:text-white hover:bg-purple-500/20 transition"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span>Dashboard</span>
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
        </header>
      ) : (
        <div className="h-[68px] shrink-0" aria-hidden="true" />
      )}

      {/* MAIN CONTAINER FOR DYNAMIC FLOW SCREENS */}
      <main
        onClick={() => {
          if (
            isOnLaunchScreen &&
            launchConfig.launchLayout === 'touch-anywhere'
          ) {
            advanceFromCurrentNode();
          }
        }}
        className={`relative ${isGalleryPreviewOpen ? 'z-[60]' : 'z-10'} flex-1 flex items-center justify-center w-full px-4 py-2 ${
          isOnLaunchScreen &&
          launchConfig.launchLayout === 'touch-anywhere'
            ? 'cursor-pointer'
            : ''
        }`}
      >
        {isLoadingKiosk ? (
          <div className="flex flex-col items-center gap-3 text-purple-300">
            <Loader2 className="w-8 h-8 animate-spin" />
            <span className="font-tech text-xs tracking-widest uppercase">
              MEMUAT INTERACTIVE FLOW...
            </span>
          </div>
        ) : isLockedByPin ? (
          /* SECURITY PIN GATE SEBELUM MASUK LAUNCH SCREEN */
          <section
            aria-label="Security PIN Verification"
            className="w-full max-w-md bg-[#0d0b14]/95 backdrop-blur-xl border border-purple-500/35 rounded-3xl p-7 sm:p-8 shadow-[0_0_60px_rgba(168,85,247,0.22)] space-y-6"
          >
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-purple-600/20 border border-purple-500/40 flex items-center justify-center text-purple-300 shadow-[0_0_25px_rgba(168,85,247,0.3)]">
                <LockKeyhole className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/30 text-[10px] font-mono font-bold tracking-widest uppercase text-purple-300">
                  {kode} • {eventTitle}
                </span>
                <h1 className="font-tech text-xl sm:text-2xl font-extrabold tracking-wider text-white uppercase pt-1">
                  SECURITY PIN
                </h1>
                <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
                  Masukkan kode Security PIN untuk membuka event dan masuk ke Launch Screen.
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => void handleVerifySecurityPin(e)}
              className="space-y-4"
            >
              <div className="relative flex items-center">
                <input
                  type={showPinInput ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  maxLength={12}
                  value={pinInput}
                  disabled={isVerifyingPin}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\s+/g, '').slice(0, 12));
                    if (pinError) setPinError(null);
                  }}
                  placeholder="Masukkan Security PIN"
                  aria-label="Security PIN"
                  className={`w-full bg-[#131020] border rounded-xl pl-4 pr-11 py-3.5 text-center text-lg font-mono tracking-[0.35em] text-white placeholder:tracking-normal placeholder:text-sm placeholder:text-gray-500 outline-none transition-colors ${
                    pinError
                      ? 'border-rose-500/70 focus:border-rose-400'
                      : 'border-white/15 focus:border-purple-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPinInput((prev) => !prev)}
                  aria-label={showPinInput ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                  className="absolute right-3 p-1.5 text-gray-400 hover:text-white transition-colors cursor-pointer"
                >
                  {showPinInput ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>

              {pinError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300 text-center font-medium"
                >
                  {pinError}
                </div>
              )}

              {/* Touch-friendly Numeric Keypad */}
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    disabled={isVerifyingPin}
                    onClick={() => {
                      setPinInput((prev) =>
                        prev.length < 12 ? `${prev}${digit}` : prev
                      );
                      if (pinError) setPinError(null);
                    }}
                    className="py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] active:scale-95 border border-white/10 text-base font-mono font-bold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={isVerifyingPin || !pinInput}
                  onClick={() => {
                    setPinInput('');
                    setPinError(null);
                  }}
                  className="py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] active:scale-95 border border-white/10 text-xs font-tech font-bold uppercase tracking-wider text-gray-300 transition cursor-pointer disabled:opacity-40"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={isVerifyingPin}
                  onClick={() => {
                    setPinInput((prev) =>
                      prev.length < 12 ? `${prev}0` : prev
                    );
                    if (pinError) setPinError(null);
                  }}
                  className="py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] active:scale-95 border border-white/10 text-base font-mono font-bold text-white transition cursor-pointer disabled:opacity-50"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={isVerifyingPin || !pinInput}
                  aria-label="Hapus digit terakhir"
                  onClick={() => {
                    setPinInput((prev) => prev.slice(0, -1));
                    if (pinError) setPinError(null);
                  }}
                  className="py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] active:scale-95 border border-white/10 flex items-center justify-center text-gray-300 transition cursor-pointer disabled:opacity-40"
                >
                  <Delete className="w-4 h-4" />
                </button>
              </div>

              <button
                type="submit"
                disabled={isVerifyingPin || !pinInput.trim()}
                className="w-full py-3.5 px-6 rounded-xl neon-btn-purple text-white font-tech text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isVerifyingPin ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>MEMVERIFIKASI...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>BUKA LAUNCH SCREEN</span>
                  </>
                )}
              </button>
            </form>
          </section>
        ) : hasUnconnectedFlowNodes ? (
          /* ALERT PAGE: ADA NODE DI INTERACTIVE FLOW YANG KABELNYA BELUM TERHUBUNG */
          <section
            role="alert"
            aria-live="assertive"
            className="max-w-xl w-full bg-[#0d0b14]/95 border border-amber-500/50 rounded-3xl p-7 sm:p-9 text-center space-y-6 shadow-[0_0_60px_rgba(245,158,11,0.18)]"
          >
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center text-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.25)]">
              <Unplug className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[10px] font-tech font-bold tracking-widest uppercase">
                <TriangleAlert className="w-3.5 h-3.5" />
                <span>Peringatan Interactive Flow</span>
              </div>
              <h1 className="font-tech text-xl sm:text-2xl font-extrabold tracking-wider uppercase text-white">
                ADA NODE YANG KABELNYA BELUM TERHUBUNG
              </h1>
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-md mx-auto">
                Kiosk belum dapat dijalankan karena terdapat node di{' '}
                <strong className="text-white">Interactive Flow</strong> yang belum
                tersambung kabelnya. Silakan hubungkan seluruh node terlebih dahulu.
              </p>
            </div>

            <div className="bg-black/50 border border-white/10 rounded-2xl p-4 text-left space-y-2.5 max-h-56 overflow-y-auto">
              <p className="text-[10px] font-tech font-bold tracking-widest uppercase text-amber-300">
                Node Bermasalah ({flowConnectionReport.unconnectedNodes.length})
              </p>
              <div className="space-y-2">
                {flowConnectionReport.unconnectedNodes.map((node) => {
                  const isIsolated = flowConnectionReport.isolatedNodes.some(
                    (n) => n.id === node.id
                  );
                  return (
                    <div
                      key={node.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#151221] border border-amber-500/25"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: node.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {node.label}
                          </div>
                          <div className="text-[10px] text-zinc-400 uppercase tracking-wider truncate">
                            {node.subtitle}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-[10px] font-bold text-amber-300">
                        {isIsolated ? 'Kabel belum terhubung' : 'Terputus dari alur'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              {kode && (
                <Link
                  href={`/event/${encodeURIComponent(kode)}/settings/interactive-flow`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl neon-btn-purple text-white text-xs font-tech font-bold uppercase tracking-wider"
                >
                  <GitBranch className="w-4 h-4" />
                  <span>Buka Interactive Flow</span>
                </Link>
              )}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-zinc-200 text-xs font-tech font-bold uppercase tracking-wider transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Cek Ulang</span>
              </button>
            </div>
          </section>
        ) : isGalleryOverlayOpen || activeNode?.type === 'GALLERY_SCREEN' ? (
          /* GALLERY SCREEN (Interactive Preview + DB Persisted) */
          <GalleryScreenView
            eventCode={kode || ''}
            eventTitle={eventTitle}
            photos={galleryPhotos}
            isLoading={isLoadingGallery}
            saveStatus={gallerySaveStatus}
            saveError={gallerySaveError}
            onRetrySave={retryLastBoothSave}
            outputConfig={outputConfig}
            guestConfig={guestConfig}
            printConfig={printConfig}
            onNewPhoto={() => {
              if (activeNode?.type === 'GALLERY_SCREEN') {
                advanceFromCurrentNode();
              } else {
                setIsGalleryOverlayOpen(false);
                const launchNode = flowNodes.find(
                  (n) => n.type === 'LAUNCH_SCREEN'
                );
                const nextAfterLaunch = launchNode
                  ? resolveNextExecutableNode(launchNode.id, flowNodes, flowEdges)
                  : null;
                const targetNode =
                  nextAfterLaunch ??
                  flowNodes.find((n) => n.type === 'TEMPLATE_SELECTION') ??
                  flowNodes.find((n) => n.type === 'CONCEPT_SELECTION');
                if (targetNode) {
                  navigateToNode(targetNode.id, true);
                } else {
                  advanceFromCurrentNode();
                }
              }
            }}
            onRegeneratePhoto={handleRegenerateFromGallery}
            onDeletePhoto={handleDeleteFromGallery}
            onPreviewOpenChange={setIsGalleryPreviewOpen}
          />
        ) : !activeNode ? (
          /* FALLBACK JIKA BELUM ADA NODE AKTIF DI INTERACTIVE FLOW */
          <section className="max-w-md w-full bg-[#0d0b14]/90 border border-purple-500/30 rounded-2xl p-8 text-center space-y-4">
            <GitBranch className="w-10 h-10 text-purple-400 mx-auto" />
            <h2 className="font-tech text-lg font-bold tracking-wider uppercase">
              FLOW BELUM DIATUR
            </h2>
            <p className="text-xs text-gray-400 leading-relaxed">
              Belum ada node aktif di Interactive Flow untuk event ini. Tambahkan node pada menu Interactive Flow.
            </p>
            {kode && (
              <Link
                href={`/event/${encodeURIComponent(kode)}/settings/interactive-flow`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl neon-btn-purple text-xs font-tech font-bold uppercase tracking-wider"
              >
                <GitBranch className="w-4 h-4" />
                <span>Buka Interactive Flow</span>
              </Link>
            )}
          </section>
        ) : activeNode.type === 'LAUNCH_SCREEN' ? (
          /* 1. LAUNCH SCREEN (Dari Event Identity & UI) */
          <section className="w-full max-w-4xl min-h-[calc(100vh-140px)] flex flex-col justify-between py-6 transition-all duration-500">
            <div className={`flex-1 flex flex-col w-full ${openingVerticalClass}`}>
              {renderLaunchLogo('top')}

              <div className="space-y-3 w-full">
                {launchConfig.enableEventName && (
                  <h1
                    style={
                      launchConfig.typographyEnabled
                        ? {
                            fontFamily: getLaunchFontFamily(launchConfig.titleFont),
                            fontSize: `clamp(${Math.round(
                              launchConfig.titleSize * 0.85
                            )}px, 5vw, ${Math.round(launchConfig.titleSize * 1.45)}px)`,
                            color: launchConfig.titleColor,
                            opacity: launchConfig.titleOpacity / 100,
                            textAlign: launchConfig.titleAlign,
                            textShadow: launchConfig.titleGlow
                              ? `0 0 22px ${hexToRgba(
                                  launchConfig.primaryBg,
                                  0.85
                                )}, 0 4px 16px rgba(0,0,0,0.9)`
                              : '0 2px 10px rgba(0,0,0,0.8)',
                          }
                        : {
                            fontFamily: 'Arial, Helvetica, sans-serif',
                            fontSize: 'clamp(28px, 5vw, 52px)',
                            color: '#ffffff',
                            opacity: 1,
                            textAlign: 'center',
                          }
                    }
                    className="font-black uppercase tracking-wider leading-tight break-words w-full"
                  >
                    {eventTitle}
                  </h1>
                )}

                {launchConfig.enableEventDesc && eventDescription && (
                  <p
                    style={
                      launchConfig.typographyEnabled
                        ? {
                            fontFamily: getLaunchFontFamily(launchConfig.descFont),
                            fontSize: `${Math.round(launchConfig.descSize * 1.15)}px`,
                            letterSpacing: launchConfig.descSpacing,
                            color: launchConfig.descColor,
                            opacity: launchConfig.descOpacity / 100,
                            textAlign: launchConfig.descAlign,
                          }
                        : {
                            fontFamily: 'Arial, Helvetica, sans-serif',
                            fontSize: '14px',
                            color: '#e5e7eb',
                            opacity: 0.9,
                            textAlign: 'center',
                          }
                    }
                    className="uppercase leading-relaxed break-words w-full drop-shadow"
                  >
                    {eventDescription}
                  </p>
                )}
              </div>

              {renderLaunchLogo('below-title')}

              {launchConfig.buttonsEnabled && launchConfig.btnPos === 'below-title' && (
                <div className="mt-8 flex justify-center w-full">
                  {renderLaunchButtons()}
                </div>
              )}
            </div>

            <div className="w-full flex flex-col items-center gap-4 pt-6">
              {launchConfig.buttonsEnabled && launchConfig.btnPos === 'bottom' && (
                <div className="w-full flex justify-center">
                  {renderLaunchButtons()}
                </div>
              )}
              {renderLaunchLogo('bottom')}
            </div>
          </section>
        ) : activeNode.type === 'CONCEPT_SELECTION' ? (
          /* 2. CHOOSE CONCEPT SCREEN (Dari Node Concept Selection + Tab Concepts) */
          <section
            className={`w-full max-w-6xl flex flex-col items-center justify-center text-center space-y-5 transition-all duration-300 ${
              isConceptExiting
                ? conceptNodeSettings.animationOut === 'split'
                  ? 'opacity-0 scale-105'
                  : 'opacity-0'
                : 'opacity-100'
            }`}
          >
            <div>
              <h2 className="text-2xl md:text-4xl font-extrabold font-tech tracking-wider neon-text-purple uppercase">
                CHOOSE CONCEPT
              </h2>
              <p className="text-xs font-tech text-purple-300/70 tracking-widest uppercase mt-1">
                SELECT YOUR TRANSFORMATION
              </p>
            </div>

            {conceptNodeSettings.eventDescPosition === 'top' && (
              <div className="px-5 py-2.5 rounded-xl bg-black/50 border border-white/10 backdrop-blur-sm max-w-2xl">
                <div className="font-tech text-sm font-bold text-purple-300 tracking-wider uppercase">
                  {eventTitle}
                </div>
                {eventDescription && (
                  <p className="text-xs text-zinc-300 mt-0.5">{eventDescription}</p>
                )}
              </div>
            )}

            {conceptNodeSettings.selectorStyle === 'grid' ? (
              <div className="w-full max-w-6xl max-h-[60vh] overflow-y-auto px-3 sm:px-6 py-3">
                <div
                  style={{ maxWidth: `${conceptGridMaxWidthPx}px` }}
                  className={`grid ${conceptGridColsClass} gap-4 sm:gap-5 w-full mx-auto items-start justify-items-center p-2`}
                >
                  {safeConcepts.map((concept, idx) => {
                    const isCenter = idx === activeConceptIndex % safeConcepts.length;
                    return (
                      <div
                        key={concept.id}
                        style={{
                          animationDelay: conceptNodeSettings.animationEnabled
                            ? `${idx * 45}ms`
                            : undefined,
                        }}
                        className={`w-full min-w-0 flex justify-center ${conceptAnimInClass}`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveConceptIndex(idx)}
                          style={{
                            maxWidth: `${conceptNodeSettings.cardWidth}px`,
                          }}
                          className={`${conceptAspectClass} ${conceptRoundingClass} relative w-full overflow-hidden cursor-pointer shadow-2xl flex flex-col justify-end p-3 border transition-all duration-200 text-left ${
                            isCenter
                              ? 'neon-border-purple ring-2 ring-purple-400/70 -translate-y-0.5'
                              : 'border-white/15 hover:border-purple-400/70 hover:-translate-y-0.5'
                          }`}
                        >
                          <NextImage
                            src={concept.image}
                            alt={concept.title}
                            fill
                            sizes="320px"
                            unoptimized
                            className="object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
                          <div className="relative z-10 w-full text-center space-y-0.5">
                            <h3 className="font-tech font-bold text-xs sm:text-sm text-white tracking-wider leading-tight truncate">
                              {concept.title}
                            </h3>
                            <p className="text-[9px] font-tech text-purple-300 tracking-widest opacity-80 uppercase truncate">
                              {concept.subtitle}
                            </p>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="relative w-full flex items-center justify-center min-h-[400px] md:min-h-[460px] my-2 overflow-hidden carousel-perspective">
                <button
                  type="button"
                  onClick={handlePrevConcept}
                  aria-label="Previous Concept"
                  className="absolute left-2 md:left-8 z-30 w-12 h-12 rounded-full bg-black/60 border border-white/20 hover:border-purple-500 text-white flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>

                <div className="relative w-full max-w-4xl h-[420px] flex items-center justify-center">
                  {safeConcepts.map((concept, idx) => {
                    const total = safeConcepts.length;
                    const currentIdx = activeConceptIndex % total;
                    const offset = idx - currentIdx;

                    const isCenter = offset === 0;
                    const isLeft =
                      total > 1 &&
                      (offset === -1 || (offset === total - 1 && currentIdx === 0));
                    const isRight =
                      total > 1 &&
                      (offset === 1 ||
                        (offset === -(total - 1) && currentIdx === total - 1));

                    let transformStyle = `translateX(${offset * 100}%) scale(0.6)`;
                    let zIndex = 0;
                    let opacity = 0;

                    if (isCenter) {
                      transformStyle = 'translateX(0) scale(1) translateZ(0)';
                      zIndex = 20;
                      opacity = 1;
                    } else if (isLeft) {
                      transformStyle =
                        conceptNodeSettings.animationOut === 'split' && isConceptExiting
                          ? 'translateX(-120%) scale(0.75)'
                          : 'translateX(-70%) scale(0.85) rotateY(15deg)';
                      zIndex = 10;
                      opacity = 0.6;
                    } else if (isRight) {
                      transformStyle =
                        conceptNodeSettings.animationOut === 'split' && isConceptExiting
                          ? 'translateX(120%) scale(0.75)'
                          : 'translateX(70%) scale(0.85) rotateY(-15deg)';
                      zIndex = 10;
                      opacity = 0.6;
                    }

                    return (
                      <div
                        key={concept.id}
                        onClick={() => setActiveConceptIndex(idx)}
                        style={{
                          width: `${conceptNodeSettings.cardWidth}px`,
                          maxWidth: '72vw',
                          transform: transformStyle,
                          zIndex,
                          opacity,
                        }}
                        className={`carousel-card absolute ${conceptAspectClass} ${conceptRoundingClass} ${
                          isCenter ? conceptAnimInClass : ''
                        } max-h-[420px] overflow-hidden cursor-pointer shadow-2xl flex flex-col justify-end p-4 border ${
                          isCenter ? 'neon-border-purple' : 'border-white/10'
                        }`}
                      >
                        <NextImage
                          src={concept.image}
                          alt={concept.title}
                          fill
                          sizes="(max-width: 768px) 256px, 320px"
                          unoptimized
                          className="object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
                        <div className="relative z-10 text-center space-y-1">
                          <h3 className="font-tech font-bold text-lg md:text-xl text-white tracking-wider leading-tight">
                            {concept.title}
                          </h3>
                          <p className="text-[10px] font-tech text-purple-300 tracking-widest opacity-80 uppercase">
                            {concept.subtitle}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleNextConcept}
                  aria-label="Next Concept"
                  className="absolute right-2 md:right-8 z-30 w-12 h-12 rounded-full bg-black/60 border border-white/20 hover:border-purple-500 text-white flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </div>
            )}

            {conceptNodeSettings.eventDescPosition === 'bottom' && (
              <div className="px-5 py-2.5 rounded-xl bg-black/50 border border-white/10 backdrop-blur-sm max-w-2xl">
                <div className="font-tech text-sm font-bold text-purple-300 tracking-wider uppercase">
                  {eventTitle}
                </div>
                {eventDescription && (
                  <p className="text-xs text-zinc-300 mt-0.5">{eventDescription}</p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleConfirmConceptWithAnim}
              className="py-3 px-8 neon-btn-purple text-white font-tech font-bold text-sm tracking-widest uppercase rounded-md transition transform hover:scale-105 inline-flex items-center gap-2 cursor-pointer"
            >
              <span>CONFIRM CONCEPT</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>
        ) : activeNode.type === 'TEMPLATE_SELECTION' ? (
          /* 2B. TEMPLATE SELECTION SCREEN (Daftar Overlay yang Dibintangi di Output & Overlay) */
          <section className="w-full max-w-6xl flex flex-col items-center justify-center text-center space-y-6">
            <div>
              <h2 className="text-2xl md:text-4xl font-extrabold font-tech tracking-wider neon-text-purple uppercase">
                CHOOSE TEMPLATE
              </h2>
              <p className="text-xs font-tech text-purple-300/70 tracking-widest uppercase mt-1">
                SELECT YOUR TEMPLATE SCREEN
              </p>
            </div>

            {starredTemplates.length > 0 ? (
              <>
                <div className="w-full max-w-5xl max-h-[58vh] overflow-y-auto px-2 py-2">
                  <div className="flex flex-wrap items-center justify-center gap-4 md:gap-5">
                    {starredTemplates.map((tpl, idx) => {
                      const isSelected =
                        activeTemplate?.id === tpl.id && activeTemplate?.url === tpl.url;
                      const tplSlots = getResolvedTemplateSlots(tpl);
                      const scanErr = templateScanErrors[tpl.url];
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => {
                            setActiveTemplateIndex(idx);
                            setTemplateSelectionWarning(null);
                          }}
                          style={{
                            aspectRatio: `${outputConfig.outputWidth || 1205} / ${
                              outputConfig.outputHeight || 1795
                            }`,
                          }}
                          className={`relative w-[155px] sm:w-[190px] md:w-[215px] rounded-2xl overflow-hidden cursor-pointer shadow-2xl flex flex-col justify-between border bg-[#0e091a] transition-all duration-200 text-left ${
                            isSelected
                              ? 'neon-border-purple scale-[1.03]'
                              : 'border-white/15 hover:border-purple-400/70'
                          }`}
                        >
                          {/* Overlay PNG Template */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={tpl.url}
                            alt={tpl.name}
                            className="absolute inset-0 w-full h-full object-contain z-10 pointer-events-none"
                          />

                          <div className="relative z-20 p-2.5 flex justify-between items-start gap-2">
                            {Array.isArray(tplSlots) ? (
                              tplSlots.length > 0 ? (
                                <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md border border-white/15 text-[10px] font-semibold text-purple-200 flex items-center gap-1">
                                  <Camera className="w-3 h-3 text-purple-300" />
                                  <span>{tplSlots.length} Kotak</span>
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-md bg-rose-950/90 backdrop-blur-md border border-rose-400/50 text-[10px] font-semibold text-rose-200 flex items-center gap-1">
                                  <TriangleAlert className="w-3 h-3 text-rose-300" />
                                  <span>0 Kotak</span>
                                </span>
                              )
                            ) : scanErr ? (
                              <span className="px-2 py-0.5 rounded-md bg-amber-950/90 backdrop-blur-md border border-amber-400/50 text-[10px] font-semibold text-amber-200">
                                Gagal Scan
                              </span>
                            ) : (
                              <span />
                            )}
                            {isSelected && (
                              <span className="w-6 h-6 rounded-full bg-purple-600 text-white flex items-center justify-center shadow-[0_0_12px_rgba(168,85,247,0.8)]">
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </span>
                            )}
                          </div>

                          <div className="relative z-20 bg-gradient-to-t from-black/95 via-black/60 to-transparent pt-8 pb-3 px-3">
                            <h3 className="font-tech font-bold text-xs sm:text-sm text-white tracking-wider truncate uppercase">
                              {tpl.name}
                            </h3>
                            {tpl.dimensions && (
                              <p className="text-[10px] font-tech text-purple-300/85 tracking-wider truncate mt-0.5">
                                {tpl.dimensions}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {templateSelectionWarning && (
                  <div className="max-w-lg w-full rounded-xl border border-rose-500/50 bg-rose-950/70 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-center gap-2">
                    <TriangleAlert className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{templateSelectionWarning}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={isConfirmingTemplate}
                  onClick={() => {
                    void (async () => {
                      setTemplateSelectionWarning(null);
                      if (!activeTemplate) {
                        setSelectedTemplateOverlay(null);
                        advanceFromCurrentNode();
                        return;
                      }
                      let resolved = getResolvedTemplateSlots(activeTemplate);
                      if (resolved === undefined) {
                        setIsConfirmingTemplate(true);
                        try {
                          const scan = await detectOverlayPhotoSlots({
                            imageUrl: activeTemplate.url,
                            eventCode: kode || '',
                          });
                          resolved = scan.slots;
                          setDetectedTemplateSlotsMap((prev) => ({
                            ...prev,
                            [activeTemplate.url]: scan.slots,
                          }));
                          setTemplateScanErrors((prev) => {
                            const next = { ...prev };
                            delete next[activeTemplate.url];
                            return next;
                          });
                        } catch (err) {
                          const msg =
                            err instanceof Error
                              ? err.message
                              : 'Gagal memuat gambar PNG template.';
                          setTemplateScanErrors((prev) => ({
                            ...prev,
                            [activeTemplate.url]: msg,
                          }));
                          setTemplateSelectionWarning(
                            `Gagal membaca template "${activeTemplate.name}". Periksa koneksi / CORS R2 atau coba pilih template lain.`
                          );
                          return;
                        } finally {
                          setIsConfirmingTemplate(false);
                        }
                      }

                      if (!resolved || resolved.length === 0) {
                        setTemplateSelectionWarning(
                          `Template "${activeTemplate.name}" memiliki 0 slot foto. Pastikan Template memiliki area transparan atau pilih template lain.`
                        );
                        return;
                      }

                      setSelectedTemplateOverlay({
                        ...activeTemplate,
                        photoSlots: resolved,
                      });
                      advanceFromCurrentNode();
                    })();
                  }}
                  className="py-3 px-8 neon-btn-purple text-white font-tech font-bold text-sm tracking-widest uppercase rounded-md transition transform hover:scale-105 inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isConfirmingTemplate ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : null}
                  <span>CONFIRM TEMPLATE</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </>
            ) : (
              <div className="max-w-md w-full bg-[#0d0b14]/90 border border-purple-500/30 rounded-2xl p-8 text-center space-y-4">
                <Layers className="w-10 h-10 text-purple-400 mx-auto" />
                <h3 className="font-tech text-base font-bold tracking-wider uppercase text-white">
                  BELUM ADA TEMPLATE SCREEN
                </h3>
                <p className="text-xs text-gray-400 leading-relaxed">
                  Belum ada template overlay yang dibintangi (★) pada menu Settings → Output &amp; Overlay (PNG).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTemplateOverlay(null);
                    advanceFromCurrentNode();
                  }}
                  className="py-3 px-7 neon-btn-purple text-white font-tech font-bold text-xs tracking-widest uppercase rounded-md inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>LANJUTKAN</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </section>
        ) : activeNode.type === 'CAMERA_CAPTURE' ? (
          /* 3. CAMERA / CAPTURE SCREEN (STRIKE A POSE) */
          <section className="w-full max-w-4xl flex flex-col items-center justify-center text-center space-y-4 transition-all duration-500">
            <div className="w-full max-w-2xl flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="space-y-0.5 text-center sm:text-left">
                <h2 className="text-xl md:text-2xl font-bold font-tech tracking-wider neon-text-purple uppercase">
                  STRIKE A POSE
                </h2>
                <p className="text-[11px] font-tech text-purple-300/80 tracking-widest uppercase">
                  CONCEPT: {activeConcept.title}
                </p>
              </div>
              <CombinedCameraDropdown
                webcamSources={captureCamera.webcamSources}
                dslrSources={captureCamera.dslrSources}
                selectedSourceId={captureCamera.selectedSourceId}
                selectedSourceLabel={captureCamera.selectedSourceLabel}
                activeWebcamDeviceId={captureCamera.activeWebcamDeviceId}
                agentOnline={captureCamera.agentOnline}
                statusBadge={captureCamera.statusBadge}
                isCameraReady={captureCamera.isCameraReady}
                cameraError={captureCamera.cameraError}
                isScanning={captureCamera.isScanningDevices}
                disabled={isCapturingPhoto || countdown !== null}
                onSelectSource={(id) => {
                  setDslrCaptureError(null);
                  captureCamera.selectCameraSource(id);
                }}
                onRefresh={() => void captureCamera.refreshDevices(true)}
                onOpenDslrModal={() => setIsDslrModalOpen(true)}
              />
            </div>

            <div className="relative w-full max-w-2xl aspect-[4/3] sm:aspect-[16/10] bg-black rounded-2xl neon-border-purple overflow-hidden flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{
                  filter:
                    countdown !== null && countdownBeautyCss !== 'none'
                      ? countdownBeautyCss
                      : undefined,
                }}
                className={`w-full h-full object-cover -scale-x-100 ${
                  captureCamera.selectedKind === 'webcam' &&
                  captureCamera.isCameraReady &&
                  !captureCamera.cameraError
                    ? 'block'
                    : 'hidden'
                }`}
              />
              <canvas
                ref={dslrCanvasRef}
                className={`w-full h-full ${
                  captureCamera.selectedKind === 'dslr' ? 'block' : 'hidden'
                }`}
              />

              {(!captureCamera.isCameraReady || captureCamera.cameraError) && (
                <div className="flex flex-col items-center justify-center p-6 text-center space-y-4 z-10">
                  <div className="w-14 h-14 rounded-xl bg-red-900/30 border border-red-500/50 flex items-center justify-center text-red-500">
                    <TriangleAlert className="w-7 h-7" />
                  </div>
                  <div>
                    <h3 className="font-tech font-bold text-lg text-white tracking-wider uppercase">
                      {captureCamera.cameraError
                        ? 'CAMERA ERROR'
                        : captureCamera.selectedKind === 'dslr'
                          ? 'MENGHUBUNGKAN KAMERA...'
                          : 'INITIALIZING CAMERA...'}
                    </h3>
                    <p className="text-xs text-gray-400 mt-1 max-w-sm">
                      {captureCamera.cameraError ||
                        (captureCamera.selectedKind === 'dslr'
                          ? 'Menghubungkan live view DSLR via Cekreks Agent...'
                          : 'Please allow camera access in your browser.')}
                    </p>
                  </div>
                  {captureCamera.cameraError && (
                    <button
                      type="button"
                      onClick={() => void captureCamera.startPreview()}
                      className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-tech text-xs tracking-wider uppercase rounded-md font-bold transition cursor-pointer"
                    >
                      RETRY CAMERA
                    </button>
                  )}
                </div>
              )}

              {dslrCaptureError && !isCapturingPhoto && !capturedImageData && (
                <div className="absolute top-4 left-4 right-4 z-30 flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-rose-950/95 border border-rose-500/50 text-xs text-rose-100 shadow-xl">
                  <div className="flex items-center gap-2 text-left">
                    <TriangleAlert className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>{dslrCaptureError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void takePhoto()}
                    className="shrink-0 px-3.5 py-1.5 rounded-lg bg-white hover:bg-neutral-200 text-black font-bold uppercase tracking-wider cursor-pointer transition"
                  >
                    Coba lagi
                  </button>
                </div>
              )}

              {isFlashing && (
                <div className="absolute inset-0 bg-white z-40 animate-flash pointer-events-none" />
              )}

              {countdown !== null && (
                <div className="absolute inset-0 bg-black/50 z-30 flex items-center justify-center">
                  <span
                    key={countdown}
                    className="font-tech text-8xl font-black text-purple-400 animate-ping"
                  >
                    {countdown}
                  </span>
                </div>
              )}

              {isCapturingPhoto && (
                <div className="absolute inset-0 bg-black/70 z-30 flex flex-col items-center justify-center gap-3 backdrop-blur-sm">
                  <Loader2 className="w-10 h-10 animate-spin text-purple-400" />
                  <span className="font-tech text-xs font-bold tracking-widest uppercase text-white">
                    Memproses foto...
                  </span>
                </div>
              )}

              {capturedImageData && (
                <div className="absolute inset-0 bg-black/90 z-20 flex flex-col items-center justify-center p-4">
                  <NextImage
                    src={capturedImageData}
                    alt="Captured preview"
                    width={1280}
                    height={720}
                    unoptimized
                    className={`max-h-[75%] w-auto rounded-lg border border-purple-500/50 mb-4 object-contain ${activeConcept.cssFilterClass}`}
                  />
                  <div className="flex gap-4">
                    <button
                      type="button"
                      onClick={handleRetakePhoto}
                      className="px-5 py-2.5 bg-gray-800 hover:bg-gray-700 text-white font-tech text-xs uppercase tracking-wider rounded-md border border-white/20 transition cursor-pointer"
                    >
                      RETAKE
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleConfirmCameraCapture()}
                      className="px-6 py-2.5 neon-btn-purple text-white font-tech text-xs font-bold uppercase tracking-wider rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>GENERATE AI</span>
                      <Wand2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {!capturedImageData && (
                <div className="absolute bottom-4 left-0 right-0 z-10 flex justify-center items-center px-4">
                  <div className="bg-black/70 backdrop-blur-md border border-white/10 rounded-xl p-2 flex items-center space-x-3">
                    <button
                      type="button"
                      onClick={triggerCaptureSequence}
                      disabled={countdown !== null || isCapturingPhoto}
                      className="flex items-center space-x-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed px-5 py-2.5 rounded-lg font-tech text-xs tracking-wider uppercase font-bold transition cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <div className="text-left">
                        <div className="leading-none">TAKE PHOTO</div>
                        <div className="text-[9px] opacity-70 leading-tight">Use Camera</div>
                      </div>
                    </button>

                    <label className="flex items-center space-x-2 bg-gray-900 hover:bg-gray-800 border border-white/10 px-5 py-2.5 rounded-lg font-tech text-xs tracking-wider uppercase cursor-pointer transition">
                      <Upload className="w-4 h-4" />
                      <div className="text-left">
                        <div className="leading-none">UPLOAD</div>
                        <div className="text-[9px] opacity-70 leading-tight">From Gallery</div>
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleFileUpload}
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            <DslrAgentModal
              isOpen={isDslrModalOpen}
              onClose={() => setIsDslrModalOpen(false)}
              agentConfig={captureCamera.agentConfig}
              agentHealth={captureCamera.agentHealth}
              agentOnline={captureCamera.agentOnline}
              agentError={captureCamera.agentError}
              isConnecting={captureCamera.isConnectingAgent}
              lnaPermission={captureCamera.lnaPermission}
              browserSupport={captureCamera.browserSupport}
              onConnect={captureCamera.connectAgent}
              onToggleAutoCleanup={captureCamera.updateAutoCleanup}
            />
          </section>
        ) : activeNode.type === 'SCREEN_KONVENSIONAL' ? (
          /* 4. SCREEN KONVENSIONAL NODE (Dari Menu Screen Konvensional) */
          (() => {
            const parsedDims = parseOverlayDimensions(
              effectiveOutputConfig.overlayDimensions,
              effectiveOutputConfig.outputWidth,
              effectiveOutputConfig.outputHeight
            );
            const activeOverlayUrl = effectiveOutputConfig.overlayUrl || '';
            const activeScanError = activeOverlayUrl
              ? templateScanErrors[activeOverlayUrl] ?? null
              : null;
            return (
              <ScreenKonvensionalRunner
                config={screenConfig}
                photoSlots={effectiveOutputConfig.photoSlots}
                hasTemplateOverlay={Boolean(activeOverlayUrl)}
                slotScanError={activeScanError}
                outputWidth={parsedDims.width}
                outputHeight={parsedDims.height}
                templateName={effectiveOutputConfig.overlayName || undefined}
                isFullscreen={isFullscreen}
                onToggleFullscreen={() => void toggleFullScreen()}
                onBack={handleGoBack}
                onComplete={handleKonvensionalComplete}
              />
            );
          })()
        ) : activeNode.type === 'AI_PROCESSING' ? (
          /* 5. AI PROCESSING NODE (Loading Bar + Persentase Default) */
          <section className="w-full max-w-lg flex flex-col items-center justify-center text-center space-y-6 bg-[#0d0b14]/90 border border-purple-500/30 rounded-3xl p-8 md:p-10 shadow-[0_0_50px_rgba(168,85,247,0.2)]">
            <div className="w-16 h-16 rounded-2xl bg-purple-600/20 border border-purple-500/40 flex items-center justify-center text-purple-300 shadow-[0_0_25px_rgba(168,85,247,0.3)]">
              <Sparkles className="w-8 h-8 animate-pulse" />
            </div>

            <div className="space-y-1.5">
              <h2 className="font-tech text-xl md:text-2xl font-extrabold tracking-wider neon-text-purple uppercase">
                AI PROCESSING
              </h2>
              <p className="text-xs font-tech text-gray-400 tracking-widest uppercase">
                APPLYING {activeConcept.title}
              </p>
            </div>

            <div className="w-full space-y-2">
              <div className="flex items-center justify-between text-xs font-tech">
                <span className="text-purple-300 tracking-wider">GENERATING...</span>
                <span className="font-bold text-white">{aiProgress}%</span>
              </div>
              <div className="w-full h-3.5 rounded-full bg-black/80 border border-white/10 overflow-hidden p-0.5">
                <div
                  style={{ width: `${aiProgress}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-[#ff4d6d] via-[#d946ef] to-[#8b5cf6] shadow-[0_0_15px_rgba(217,70,239,0.7)] transition-all duration-150"
                />
              </div>
            </div>
          </section>
        ) : activeNode.type === 'POST_PROCESSING' ? (
          /* 5B. POST PROCESSING NODE (Editing Otomatis langsung di Webapp) */
          (() => {
            const pp = normalizePostProcessingSettings(activeNode.settings);
            return (
              <section className="w-full max-w-lg flex flex-col items-center justify-center text-center space-y-6 bg-[#0d0b14]/90 border border-purple-500/35 rounded-3xl p-8 md:p-10 shadow-[0_0_55px_rgba(147,51,234,0.22)]">
                <div className="w-16 h-16 rounded-2xl bg-purple-600/20 border border-purple-500/40 flex items-center justify-center text-purple-300 shadow-[0_0_25px_rgba(168,85,247,0.3)]">
                  <Wand2 className="w-8 h-8 animate-pulse" />
                </div>

                <div className="space-y-1.5">
                  <h2 className="font-tech text-xl md:text-2xl font-extrabold tracking-wider neon-text-purple uppercase">
                    POST PROCESSING
                  </h2>
                  <p className="text-xs font-tech text-purple-300/85 tracking-widest uppercase">
                    {pp.filtersEnabled ? pp.activeFilter : 'AUTO EDITING WEBAPP'}
                  </p>
                </div>

                <div className="w-full space-y-2">
                  <div className="flex items-center justify-between text-xs font-tech gap-2">
                    <span className="text-purple-300 tracking-wider truncate">
                      {postProcStageText}
                    </span>
                    <span className="font-bold text-white shrink-0">
                      {postProcProgress}%
                    </span>
                  </div>
                  <div className="w-full h-3.5 rounded-full bg-black/80 border border-white/10 overflow-hidden p-0.5">
                    <div
                      style={{ width: `${postProcProgress}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-[#ff4d6d] via-[#d946ef] to-[#8b5cf6] shadow-[0_0_15px_rgba(217,70,239,0.7)] transition-all duration-150"
                    />
                  </div>
                </div>
              </section>
            );
          })()
        ) : activeNode.type === 'RESULT_SCREEN' ? (
          /* 6. RESULT SCREEN NODE (Dari Menu Guest Download Page + Output Overlay) */
          <ResultScreenView
            eventCode={kode || ''}
            eventTitle={eventTitle}
            photoUrl={resultPhotoUrl || activeConcept.image}
            qrShareUrl={savedResultCloudUrl}
            originalPhotoUrl={originalCapturePhotoUrl}
            capturedShots={resultCapturedShots}
            conceptTitle={activeConcept.title}
            outputConfig={effectiveOutputConfig}
            guestConfig={guestConfig}
            printConfig={printConfig}
            autoResetSeconds={
              launchConfig.autoReset ? launchConfig.autoResetSeconds : null
            }
            regenCount={resultRegenCount}
            saveStatus={gallerySaveStatus}
            saveError={gallerySaveError}
            onRetrySave={retryLastBoothSave}
            onRegenerate={handleRegenerateResult}
            onRetake={
              retakeCaptureNode
                ? () => {
                    setCapturedImageData(null);
                    navigateToNode(retakeCaptureNode.id, false);
                  }
                : undefined
            }
            onFinishSession={resetFlowToStart}
          />
        ) : null}
      </main>

      {/* FOOTER */}
      {!isOnScreenKonvensional && (
        <footer className="relative z-10 w-full py-4 text-center text-gray-400 text-[10px] font-tech tracking-widest uppercase">
          © CEKREKS.ID • ALL RIGHTS RESERVED
        </footer>
      )}
    </div>
  );
}
