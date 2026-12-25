'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Settings,
  Plus,
  Smartphone,
  QrCode,
  Monitor,
  Image as ImageIcon,
  Mic,
  Camera,
  Sparkles,
  CheckCircle2,
  CreditCard,
  ChevronRight,
  Layers,
  FileText,
  HelpCircle,
  Trash2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Lock,
  Unlock,
  Sliders,
  ExternalLink,
  ScreenShare,
  Loader2,
  AlertCircle,
  LayoutGrid,
  Star,
  Wand2,
} from 'lucide-react';
import { useRegisterSettingsSave } from '@/components/event/EventSettingsContext';
import ConceptSelectionSidebar from '@/components/event/interactive-flow/ConceptSelectionSidebar';
import PostProcessingSidebar from '@/components/event/interactive-flow/PostProcessingSidebar';
import CanvasNodePreview from '@/components/event/interactive-flow/CanvasNodePreview';
import type { PreviewConceptCard } from '@/components/event/interactive-flow/CanvasConceptPreview';
import {
  DEFAULT_EVENT_IDENTITY_CONFIG,
  DEFAULT_EVENT_OUTPUT_CONFIG,
  DEFAULT_GUEST_DOWNLOAD_CONFIG,
  DEFAULT_SCREEN_KONVENSIONAL_CONFIG,
  type EventConceptsApiResponse,
  type EventIdentityConfig,
  type EventOutputConfig,
  type EventSettingsApiResponse,
  type GuestDownloadConfig,
  type ScreenKonvensionalConfig,
} from '@/lib/event-settings-types';
import {
  type ConceptSelectionNodeSettings,
  DEFAULT_FLOW_EDGES,
  DEFAULT_FLOW_NODES,
  DEFAULT_INTERACTIVE_GLOBAL_SETTINGS,
  type FlowEdge,
  type FlowNode,
  getNodeSettingsLinkInfo,
  type InteractiveFlowApiResponse,
  type InteractiveFlowGlobalSettings,
  isSupportedRuntimeNodeType,
  normalizeConceptSelectionSettings,
  normalizePostProcessingSettings,
  type PostProcessingNodeSettings,
} from '@/lib/interactive-flow-types';

interface CatalogNodeItem {
  type: string;
  label: string;
  subtitle: string;
  color: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}

interface ConnectingState {
  nodeId: string;
  portType: 'top' | 'bottom';
}

const NODE_CATALOG: CatalogNodeItem[] = [
  { type: 'CUSTOM_UI', label: 'CUSTOM UI', subtitle: 'CUSTOM STEP', color: '#a855f7', icon: Smartphone },
  { type: 'QR_BOOTH', label: 'QR BOOTH NODE', subtitle: 'QR SCAN', color: '#06b6d4', icon: QrCode },
  { type: 'LIVE_MONITOR', label: 'LIVE MONITOR', subtitle: 'DISPLAY', color: '#22d3ee', icon: Monitor },
  { type: 'LAUNCH_SCREEN', label: 'LAUNCH SCREEN', subtitle: 'CORE STEP', color: '#3b82f6', icon: Smartphone },
  { type: 'CONCEPT_SELECTION', label: 'CONCEPT SELECTION', subtitle: 'CONCEPT SELECT', color: '#ec4899', icon: ImageIcon },
  { type: 'TEMPLATE_SELECTION', label: 'TEMPLATE SELECTION', subtitle: 'TEMPLATE SCREEN', color: '#8b5cf6', icon: LayoutGrid },
  { type: 'AI_CONVERSATIONAL', label: 'AI CONVERSATIONAL', subtitle: 'VOICE AI', color: '#a855f7', icon: Mic },
  { type: 'CAMERA_CAPTURE', label: 'CAMERA / CAPTURE', subtitle: 'CORE STEP', color: '#f43f5e', icon: Camera },
  { type: 'SCREEN_KONVENSIONAL', label: 'SCREEN KONVENSIONAL', subtitle: 'CAPTURE SCREEN', color: '#f59e0b', icon: ScreenShare },
  { type: 'AI_PROCESSING', label: 'AI PROCESSING', subtitle: 'CORE STEP', color: '#6366f1', icon: Sparkles },
  { type: 'POST_PROCESSING', label: 'POST PROCESSING', subtitle: 'AUTO EDITING', color: '#9333ea', icon: Wand2 },
  { type: 'RESULT_SCREEN', label: 'RESULT SCREEN', subtitle: 'CORE STEP', color: '#10b981', icon: CheckCircle2 },
  { type: 'GALLERY_SCREEN', label: 'GALLERY SCREEN', subtitle: 'MEDIA VIEW', color: '#ec4899', icon: ImageIcon },
  { type: 'PAYMENT_QRIS', label: 'PAYMENT (QRIS)', subtitle: 'TRANSACTION', color: '#22c55e', icon: CreditCard },
  { type: 'SWITCH_ROUTER', label: 'SWITCH ROUTER', subtitle: 'LOGIC BRANCH', color: '#06b6d4', icon: ChevronRight },
  { type: 'IMAGE_EDITOR', label: 'IMAGE RESULT EDITOR', subtitle: 'OVERLAY & FRAME', color: '#a855f7', icon: Layers },
  { type: 'FORM_EDITOR', label: 'FORM EDITOR', subtitle: 'USER DATA', color: '#9333ea', icon: FileText },
  { type: 'CHECK_IN', label: 'CHECK IN', subtitle: 'ATTENDANCE', color: '#10b981', icon: CheckCircle2 },
  { type: 'REGISTRATION', label: 'REGISTRATION', subtitle: 'ONBOARDING', color: '#a855f7', icon: CheckCircle2 },
  { type: 'QUIZ_EDITOR', label: 'QUIZ EDITOR', subtitle: 'INTERACTIVE QUIZ', color: '#eab308', icon: HelpCircle },
];

const NODE_WIDTH = 215;
const NODE_HEIGHT = 115;

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 border-b border-white/5 last:border-b-0">
      <span className="text-[11px] text-zinc-400">{label}</span>
      <span className="text-[11px] font-semibold text-white text-right truncate max-w-[58%]">
        {value}
      </span>
    </div>
  );
}

function createUniqueFlowId(
  prefix: 'node' | 'edge',
  existingIds: Iterable<string>,
  counterRef: React.MutableRefObject<number>
): string {
  const used = new Set<string>();
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  let maxSequential = 0;

  for (const id of existingIds) {
    used.add(id);
    const match = pattern.exec(id);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isSafeInteger(parsed) && parsed < 1_000_000_000 && parsed > maxSequential) {
        maxSequential = parsed;
      }
    }
  }

  let nextNumber = Math.max(counterRef.current, maxSequential) + 1;
  while (used.has(`${prefix}-${nextNumber}`)) {
    nextNumber += 1;
  }
  counterRef.current = nextNumber;
  return `${prefix}-${nextNumber}`;
}

export default function InteractiveFlowPage() {
  const { kode } = useParams<{ kode: string }>();

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isLoadingFlow, setIsLoadingFlow] = useState<boolean>(() => Boolean(kode));
  const [loadError, setLoadError] = useState<string | null>(null);

  // Flow Canvas States
  const [nodes, setNodes] = useState<FlowNode[]>(DEFAULT_FLOW_NODES);
  const [edges, setEdges] = useState<FlowEdge[]>(DEFAULT_FLOW_EDGES);
  const [globalSettings, setGlobalSettings] =
    useState<InteractiveFlowGlobalSettings>(DEFAULT_INTERACTIVE_GLOBAL_SETTINGS);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>('node-1');
  const [isAddMenuOpen, setIsAddMenuOpen] = useState<boolean>(false);

  // Read-only Settings Summaries from DB
  const [eventTitle, setEventTitle] = useState<string>('ARTBOOTH');
  const [eventDesc, setEventDesc] = useState<string>('AI PHOTO EXPERIENCE');
  const [identityConfig, setIdentityConfig] = useState<EventIdentityConfig>(
    DEFAULT_EVENT_IDENTITY_CONFIG
  );
  const [outputConfig, setOutputConfig] = useState<EventOutputConfig>(
    DEFAULT_EVENT_OUTPUT_CONFIG
  );
  const [screenConfig, setScreenConfig] = useState<ScreenKonvensionalConfig>(
    DEFAULT_SCREEN_KONVENSIONAL_CONFIG
  );
  const [guestDownloadConfig, setGuestDownloadConfig] = useState<GuestDownloadConfig>(
    DEFAULT_GUEST_DOWNLOAD_CONFIG
  );
  const [conceptsCount, setConceptsCount] = useState<number | null>(null);
  const [previewConcepts, setPreviewConcepts] = useState<PreviewConceptCard[]>([]);
  const [conceptAnimNonce, setConceptAnimNonce] = useState<number>(0);

  // Canvas Transform & Interaction States
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [panStart, setPanStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Node Dragging State
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Cable Connection Dragging State
  const [connectingFrom, setConnectingFrom] = useState<ConnectingState | null>(null);
  const [mouseCanvasPos, setMouseCanvasPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Live Preview Device Orientation (strictly local preview, never saved to DB)
  const [previewOrientation, setPreviewOrientation] = useState<'PORTRAIT' | 'LANDSCAPE'>('PORTRAIT');

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nodeIdCounterRef = useRef<number>(0);
  const edgeIdCounterRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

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

    async function loadData() {
      setIsLoadingFlow(true);
      setLoadError(null);
      try {
        const [flowRes, settingsRes, conceptsRes] = await Promise.all([
          fetch(`/api/events/${encodeURIComponent(kode)}/interactive-flow`, {
            cache: 'no-store',
          }),
          fetch(`/api/events/${encodeURIComponent(kode)}/settings`, {
            cache: 'no-store',
          }),
          fetch(`/api/events/${encodeURIComponent(kode)}/concepts`, {
            cache: 'no-store',
          }),
        ]);

        const flowData = (await flowRes.json().catch(() => null)) as
          | InteractiveFlowApiResponse
          | null;
        const settingsData = (await settingsRes.json().catch(() => null)) as
          | EventSettingsApiResponse
          | null;
        const conceptsData = (await conceptsRes.json().catch(() => null)) as
          | EventConceptsApiResponse
          | null;

        if (cancelled) return;

        if (!flowRes.ok || !flowData?.ok || !flowData.flow) {
          setLoadError(flowData?.error || 'Gagal memuat Interactive Flow.');
        } else {
          setNodes(flowData.flow.nodes);
          setEdges(flowData.flow.edges);
          setGlobalSettings(flowData.flow.globalSettings);
          setSelectedNodeId(flowData.flow.nodes[0]?.id ?? null);
        }

        if (settingsRes.ok && settingsData?.ok && settingsData.event) {
          setEventTitle(settingsData.event.title || 'ARTBOOTH');
          setEventDesc(settingsData.event.description || '');
          if (settingsData.settings?.identityConfig) {
            setIdentityConfig(settingsData.settings.identityConfig);
          }
          if (settingsData.settings?.outputConfig) {
            setOutputConfig(settingsData.settings.outputConfig);
          }
          if (settingsData.settings?.screenEditorConfig) {
            setScreenConfig(settingsData.settings.screenEditorConfig);
          }
          if (settingsData.settings?.guestDownloadConfig) {
            setGuestDownloadConfig(settingsData.settings.guestDownloadConfig);
          }
        }

        if (conceptsRes.ok && conceptsData?.ok) {
          const activeList =
            conceptsData.hasSavedConcepts && Array.isArray(conceptsData.concepts)
              ? conceptsData.concepts.filter((c) => c.isActive)
              : [];
          setConceptsCount(
            conceptsData.hasSavedConcepts && Array.isArray(conceptsData.concepts)
              ? activeList.length
              : null
          );
          setPreviewConcepts(
            activeList.map((c) => ({
              id: c.id,
              title: c.title,
              subtitle: c.subtitle,
              thumbnailUrl: c.thumbnailUrl,
            }))
          );
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Gagal memuat Interactive Flow:', err);
          setLoadError('Terjadi kesalahan saat memuat Interactive Flow.');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingFlow(false);
        }
      }
    }

    void loadData();
    return () => {
      cancelled = true;
    };
  }, [kode]);

  const handleSaveFlow = useCallback(async () => {
    if (!kode) {
      return { ok: false, message: 'Kode event tidak ditemukan.' };
    }

    const res = await fetch(
      `/api/events/${encodeURIComponent(kode)}/interactive-flow`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodes,
          edges,
          globalSettings,
        }),
      }
    );

    const data = (await res.json().catch(() => null)) as
      | InteractiveFlowApiResponse
      | null;
    if (!res.ok || !data?.ok || !data.flow) {
      return {
        ok: false,
        message: data?.error || 'Gagal menyimpan Interactive Flow.',
      };
    }

    setNodes(data.flow.nodes);
    setEdges(data.flow.edges);
    setGlobalSettings(data.flow.globalSettings);
    return {
      ok: true,
      message: 'Interactive Flow berhasil disimpan & terhubung ke Kiosk!',
    };
  }, [kode, nodes, edges, globalSettings]);

  useRegisterSettingsSave(handleSaveFlow);

  // Hapus node beserta kabel yang terhubung (tidak menyentuh event_settings di DB)
  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      if (isLocked) {
        showToast('Canvas is locked! Unlock to edit.');
        return;
      }
      setNodes((prev) => prev.filter((n) => n.id !== nodeId));
      setEdges((prev) =>
        prev.filter((edge) => edge.source !== nodeId && edge.target !== nodeId)
      );
      setSelectedNodeId((prev) => (prev === nodeId ? null : prev));
      showToast('Node removed from flow (Settings sidebar tetap aman)');
    },
    [isLocked, showToast]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') {
        return;
      }

      if ((e.key === 'Backspace' || e.key === 'Delete') && selectedNodeId && !isLocked) {
        e.preventDefault();
        handleDeleteNode(selectedNodeId);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedNodeId, isLocked, handleDeleteNode]);

  const handleAddNode = (catalogItem: CatalogNodeItem) => {
    if (isLocked) {
      showToast('Canvas is locked! Unlock to add nodes.');
      return;
    }
    const newId = createUniqueFlowId(
      'node',
      nodes.map((n) => n.id),
      nodeIdCounterRef
    );
    const stepOffset = ((nodes.length % 5) - 2) * 18;
    const centerX = (-pan.x + 420) / zoom + stepOffset;
    const centerY = (-pan.y + 240) / zoom + stepOffset;

    const newNode: FlowNode = {
      id: newId,
      type: catalogItem.type,
      label: catalogItem.label,
      subtitle: catalogItem.subtitle,
      color: catalogItem.color,
      x: Math.round(centerX),
      y: Math.round(centerY),
      settings: {},
    };

    setNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(newId);
    setIsAddMenuOpen(false);
    showToast(`Added ${catalogItem.label}`);
  };

  const screenToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      if (!canvasRef.current) return { x: 0, y: 0 };
      const rect = canvasRef.current.getBoundingClientRect();
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan, zoom]
  );

  const handleNodeMouseDown = (e: React.MouseEvent<HTMLDivElement>, node: FlowNode) => {
    e.stopPropagation();
    setSelectedNodeId(node.id);
    setIsAddMenuOpen(false);
    if (isLocked) return;

    const canvasPos = screenToCanvas(e.clientX, e.clientY);
    setDraggingNodeId(node.id);
    setDragOffset({
      x: canvasPos.x - node.x,
      y: canvasPos.y - node.y,
    });
  };

  const handlePortMouseDown = (
    e: React.MouseEvent<HTMLDivElement>,
    nodeId: string,
    portType: 'top' | 'bottom'
  ) => {
    e.stopPropagation();
    if (isLocked) {
      showToast('Canvas is locked!');
      return;
    }
    const canvasPos = screenToCanvas(e.clientX, e.clientY);
    setConnectingFrom({ nodeId, portType });
    setMouseCanvasPos(canvasPos);
  };

  const handlePortMouseUp = (
    e: React.MouseEvent<HTMLDivElement>,
    targetNodeId: string
  ) => {
    e.stopPropagation();
    if (!connectingFrom) return;

    if (connectingFrom.nodeId !== targetNodeId) {
      const sourceId =
        connectingFrom.portType === 'bottom' ? connectingFrom.nodeId : targetNodeId;
      const targetId =
        connectingFrom.portType === 'bottom' ? targetNodeId : connectingFrom.nodeId;

      const exists = edges.some(
        (edge) => edge.source === sourceId && edge.target === targetId
      );
      if (!exists) {
        const newEdgeId = createUniqueFlowId(
          'edge',
          edges.map((edge) => edge.id),
          edgeIdCounterRef
        );
        setEdges((prev) => [
          ...prev,
          { id: newEdgeId, source: sourceId, target: targetId },
        ]);
        showToast('Cable connected!');
      }
    }
    setConnectingFrom(null);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingNodeId && !isLocked) {
      const canvasPos = screenToCanvas(e.clientX, e.clientY);
      setNodes((prev) =>
        prev.map((n) =>
          n.id === draggingNodeId
            ? { ...n, x: canvasPos.x - dragOffset.x, y: canvasPos.y - dragOffset.y }
            : n
        )
      );
    } else if (connectingFrom) {
      const canvasPos = screenToCanvas(e.clientX, e.clientY);
      setMouseCanvasPos(canvasPos);
    } else if (isPanning) {
      setPan({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y,
      });
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsAddMenuOpen(false);
    if (e.button === 0 || e.button === 1) {
      setIsPanning(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  const handleCanvasMouseUp = () => {
    setDraggingNodeId(null);
    setConnectingFrom(null);
    setIsPanning(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
    setZoom((prev) => Math.min(Math.max(prev * zoomFactor, 0.4), 2.0));
  };

  const handleFitView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    showToast('View centered');
  };

  const handleEdgeDoubleClick = (e: React.MouseEvent<SVGGElement>, edgeId: string) => {
    e.stopPropagation();
    if (isLocked) {
      showToast('Canvas is locked!');
      return;
    }
    setEdges((prev) => prev.filter((edge) => edge.id !== edgeId));
    showToast('Cable removed');
  };

  const getBezierPath = (x1: number, y1: number, x2: number, y2: number) => {
    const deltaY = Math.abs(y2 - y1);
    const controlOffset = Math.max(deltaY * 0.55, 65);
    return `M ${x1} ${y1} C ${x1} ${y1 + controlOffset}, ${x2} ${y2 - controlOffset}, ${x2} ${y2}`;
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;
  const selectedLinkInfo = selectedNode
    ? getNodeSettingsLinkInfo(selectedNode.type)
    : null;

  const settingsTargetHref = (() => {
    if (!kode || !selectedLinkInfo?.hrefSuffix) return null;
    return `/event/${encodeURIComponent(kode)}/settings${selectedLinkInfo.hrefSuffix}`;
  })();

  const renderNodeSettingsSummary = (node: FlowNode) => {
    if (node.type === 'LAUNCH_SCREEN') {
      return (
        <div className="rounded-xl bg-[#18181f] border border-white/10 px-3.5 py-2">
          <SummaryRow label="Event Name" value={identityConfig.enableEventName ? eventTitle || 'Tampil' : 'Disembunyikan'} />
          <SummaryRow label="Description" value={identityConfig.enableEventDesc ? (eventDesc || 'Tampil') : 'Disembunyikan'} />
          <SummaryRow label="Launch Layout" value={identityConfig.launchLayout.toUpperCase()} />
          <SummaryRow label="Background Type" value={identityConfig.backgroundType.toUpperCase()} />
          <SummaryRow label="Background Dimmer" value={`${identityConfig.backgroundDimmer}%`} />
          <SummaryRow label="Gallery Button" value={identityConfig.enableGalleryBtn ? 'Aktif' : 'Nonaktif'} />
          <SummaryRow label="Auto Reset" value={identityConfig.autoReset ? `${identityConfig.autoResetSeconds} detik` : 'Off'} />
        </div>
      );
    }

    if (node.type === 'SCREEN_KONVENSIONAL') {
      const enabledModes = Object.entries(screenConfig.modesEnabled)
        .filter(([, v]) => v)
        .map(([k]) => k.toUpperCase())
        .join(', ');
      return (
        <div className="rounded-xl bg-[#18181f] border border-white/10 px-3.5 py-2">
          <SummaryRow label="Active Mode" value={screenConfig.activeMode.toUpperCase()} />
          <SummaryRow label="Enabled Modes" value={enabledModes || 'NONE'} />
          <SummaryRow label="Orientation" value={screenConfig.orientation.toUpperCase()} />
          <SummaryRow label="Aspect Ratio" value={screenConfig.aspectRatio} />
          <SummaryRow label="Mirror Live" value={screenConfig.mirrorLive ? 'Ya' : 'Tidak'} />
          <SummaryRow label="Flash White" value={screenConfig.flashWhite ? 'Aktif' : 'Nonaktif'} />
          <SummaryRow label="Thumbnails" value={screenConfig.thumbnails ? screenConfig.thumbPos.toUpperCase() : 'Off'} />
        </div>
      );
    }

    if (node.type === 'RESULT_SCREEN') {
      const enabledBtns = [
        guestDownloadConfig.showRegenerateBtn ? 'Regen' : null,
        guestDownloadConfig.showPrintBtn ? 'Print' : null,
        guestDownloadConfig.showVideoBtn ? 'Video' : null,
        guestDownloadConfig.showOriginalBtn ? 'Original' : null,
        guestDownloadConfig.showDownloadBtn ? 'Download' : null,
        guestDownloadConfig.showShareBtn ? 'Share' : null,
      ]
        .filter(Boolean)
        .join(', ');

      return (
        <div className="rounded-xl bg-[#18181f] border border-white/10 px-3.5 py-2">
          <SummaryRow label="Result Box Size" value={`${guestDownloadConfig.resultBoxSize}%`} />
          <SummaryRow
            label="Buttons Placement"
            value={
              guestDownloadConfig.actionPlacement === 'inside'
                ? `INSIDE (${guestDownloadConfig.insidePosition.toUpperCase()})`
                : 'BELOW BOX'
            }
          />
          <SummaryRow label="Action Buttons" value={enabledBtns || 'None'} />
          <SummaryRow label="QR Code" value={guestDownloadConfig.showQrCode ? 'Aktif' : 'Off'} />
          <SummaryRow
            label="Auto Save PC"
            value={
              guestDownloadConfig.autoSaveToPc
                ? `ON (.${guestDownloadConfig.autoSaveFormat})`
                : 'OFF'
            }
          />
          <SummaryRow label="Bg Dimmer" value={`${guestDownloadConfig.resultDimmer}%`} />
        </div>
      );
    }

    if (node.type === 'CONCEPT_SELECTION') {
      return (
        <div className="rounded-xl bg-[#18181f] border border-white/10 px-3.5 py-2">
          <SummaryRow label="Tampilan" value="CHOOSE CONCEPT (3D Carousel)" />
          <SummaryRow
            label="Konsep Aktif"
            value={conceptsCount !== null ? `${conceptsCount} konsep tersimpan` : 'Default Concepts'}
          />
        </div>
      );
    }

    if (node.type === 'TEMPLATE_SELECTION') {
      const starredTemplates = outputConfig.customOverlays.filter((item) =>
        Boolean(item.favorite)
      );
      return (
        <div className="space-y-2.5">
          <div className="rounded-xl bg-[#18181f] border border-white/10 px-3.5 py-2">
            <SummaryRow label="Tampilan" value="TEMPLATE SCREEN (Overlay)" />
            <SummaryRow
              label="Template Favorit ★"
              value={`${starredTemplates.length} dari ${outputConfig.customOverlays.length} template`}
            />
            <SummaryRow
              label="Overlay Default"
              value={
                outputConfig.overlayName ||
                (outputConfig.overlayUrl ? 'Custom Overlay' : 'Belum dipilih')
              }
            />
          </div>

          {starredTemplates.length > 0 ? (
            <div className="rounded-xl bg-[#18181f] border border-white/10 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase text-yellow-400">
                <Star className="w-3 h-3 fill-yellow-400" />
                <span>Daftar Template Screen di Kiosk</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {starredTemplates.slice(0, 6).map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-lg bg-[#101016] border border-white/10 overflow-hidden"
                    title={tpl.name}
                  >
                    <div className="aspect-[3/4] w-full bg-[#09090d] flex items-center justify-center p-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={tpl.url}
                        alt={tpl.name}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <p className="px-1.5 py-1 text-[9px] font-semibold text-zinc-200 truncate text-center border-t border-white/5">
                      {tpl.name}
                    </p>
                  </div>
                ))}
              </div>
              {starredTemplates.length > 6 && (
                <p className="text-[10px] text-zinc-400 text-center">
                  +{starredTemplates.length - 6} template lainnya
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-[11px] text-amber-200/90 leading-relaxed">
              Belum ada template yang dibintangi (★). Buka menu <strong>Output &amp; Overlay (PNG)</strong> lalu klik ikon bintang pada template yang ingin ditampilkan di Kiosk.
            </div>
          )}
        </div>
      );
    }

    if (node.type === 'CAMERA_CAPTURE') {
      return (
        <div className="rounded-xl bg-[#18181f] border border-white/10 px-3.5 py-2">
          <SummaryRow label="Tampilan" value="STRIKE A POSE (AI Capture)" />
          <SummaryRow label="Aksi" value="Ambil Foto / Upload / Retake" />
        </div>
      );
    }

    if (node.type === 'AI_PROCESSING') {
      return (
        <div className="rounded-xl bg-[#18181f] border border-white/10 px-3.5 py-2">
          <SummaryRow label="Tampilan" value="Loading Bar & Persentase" />
          <SummaryRow label="Styling Khusus" value="Default (Settings belum tersedia)" />
        </div>
      );
    }

    if (node.type === 'GALLERY_SCREEN') {
      return (
        <div className="rounded-xl bg-[#18181f] border border-white/10 px-3.5 py-2">
          <SummaryRow label="Tampilan" value="Event Photo Gallery" />
          <SummaryRow label="Aksi" value="Download & New Photo" />
        </div>
      );
    }

    return (
      <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-200 space-y-1.5">
        <div className="text-[10px] font-bold tracking-wider uppercase text-amber-300">
          SKIPPED AT RUNTIME
        </div>
        <p className="text-[11px] leading-relaxed text-amber-100/80">
          Node ini tetap tersimpan di diagram untuk pengembangan mendatang, namun otomatis dilewati (skip) saat kiosk dijalankan karena settingannya belum tersedia di menu Settings.
        </p>
      </div>
    );
  };

  const selectedConceptSettings: ConceptSelectionNodeSettings | null =
    selectedNode?.type === 'CONCEPT_SELECTION'
      ? normalizeConceptSelectionSettings(selectedNode.settings)
      : null;

  const selectedPostProcessingSettings: PostProcessingNodeSettings | null =
    selectedNode?.type === 'POST_PROCESSING'
      ? normalizePostProcessingSettings(selectedNode.settings)
      : null;

  const updateSelectedNodeSettings = useCallback(
    (
      nextSettings:
        | ConceptSelectionNodeSettings
        | PostProcessingNodeSettings
    ) => {
      if (!selectedNodeId) return;
      setNodes((prev) =>
        prev.map((n) =>
          n.id === selectedNodeId
            ? {
                ...n,
                settings: nextSettings as unknown as Record<
                  string,
                  string | number | boolean | undefined
                >,
              }
            : n
        )
      );
    },
    [selectedNodeId]
  );

  const handleTestPostProcessingFlow = useCallback(() => {
    if (!selectedPostProcessingSettings) return;
    const steps: string[] = [];
    if (selectedPostProcessingSettings.beautyEnabled) {
      steps.push(`Beauty (${selectedPostProcessingSettings.beautySmoothness}%)`);
    }
    if (selectedPostProcessingSettings.filtersEnabled) {
      steps.push(`Filter: ${selectedPostProcessingSettings.activeFilter}`);
    }
    if (selectedPostProcessingSettings.postProcEnabled) {
      steps.push('Auto Tone Polish');
    }
    showToast(
      steps.length > 0
        ? `Simulasi Post Processing: ${steps.join(' → ')}`
        : 'Semua efek Post Processing sedang Nonaktif.'
    );
  }, [selectedPostProcessingSettings, showToast]);

  const selectedCatalogItem = selectedNode
    ? NODE_CATALOG.find((c) => c.type === selectedNode.type)
    : null;
  const SelectedIcon = selectedCatalogItem?.icon ?? Smartphone;

  return (
    <div className="h-[calc(100dvh-73px)] w-full overflow-hidden bg-[#101014] text-white flex flex-col select-none">
      <style>{`
        .canvas-dots {
          background-image: radial-gradient(rgba(255, 255, 255, 0.14) 1.5px, transparent 1.5px);
        }
        @keyframes dashFlow {
          to {
            stroke-dashoffset: -28;
          }
        }
        .animated-cable {
          stroke-dasharray: 7 7;
          animation: dashFlow 0.85s linear infinite;
        }
        .purple-scrollbar::-webkit-scrollbar {
          width: 5px;
        }
        .purple-scrollbar::-webkit-scrollbar-track {
          background: #141418;
        }
        .purple-scrollbar::-webkit-scrollbar-thumb {
          background: #6b21a8;
          border-radius: 999px;
        }
        .purple-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #9333ea;
        }
      `}</style>

      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* ---------- LEFT / CENTER NODE CANVAS ---------- */}
        <div
          ref={canvasRef}
          onMouseDown={handleCanvasMouseDown}
          onMouseMove={handleCanvasMouseMove}
          onMouseUp={handleCanvasMouseUp}
          onMouseLeave={handleCanvasMouseUp}
          onWheel={handleWheel}
          className={`flex-1 h-full min-h-0 relative overflow-hidden bg-[#121216] canvas-dots ${
            isPanning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          style={{
            backgroundSize: `${28 * zoom}px ${28 * zoom}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`,
          }}
        >
          {/* Loading / Error Banner */}
          {isLoadingFlow && (
            <div className="absolute top-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-4 py-2 rounded-full bg-[#18181f]/95 border border-purple-500/40 text-xs text-purple-200 shadow-lg">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Memuat Interactive Flow...</span>
            </div>
          )}

          {loadError && (
            <div className="absolute top-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-950/90 border border-rose-500/40 text-xs text-rose-200 shadow-lg">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>{loadError}</span>
            </div>
          )}

          {/* FLOATING LEFT PANEL */}
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute top-5 left-5 z-20 w-64 bg-[#1c1c21]/95 backdrop-blur-md border border-white/10 rounded-2xl p-4 shadow-2xl"
          >
            <div className="flex items-center gap-2 mb-3">
              <Settings className="w-4 h-4 text-purple-400" />
              <span className="text-xs font-bold tracking-wider text-white">
                INTERACTIVE FLOW
              </span>
            </div>

            <ul className="space-y-1.5 text-[11px] text-zinc-300 mb-4">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
                <span>Click node to inspect</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                <span>Backspace to remove node</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                <span>Double click to remove cable</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                <span>Scroll to zoom in &amp; out</span>
              </li>
            </ul>

            <button
              type="button"
              onClick={() => setIsAddMenuOpen((prev) => !prev)}
              className="w-full py-2.5 px-4 rounded-xl bg-[#27272d] hover:bg-[#32323a] border border-white/10 hover:border-purple-500/50 text-white text-xs font-bold tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer shadow-inner"
            >
              <Plus className="w-4 h-4 text-purple-400" />
              <span>ADD NODE</span>
            </button>

            {isAddMenuOpen && (
              <div className="absolute left-full top-24 ml-3 w-64 max-h-[68vh] overflow-y-auto purple-scrollbar bg-[#18181d]/98 backdrop-blur-xl border border-white/15 rounded-xl shadow-[0_15px_50px_rgba(0,0,0,0.85)] z-50 divide-y divide-white/5">
                {NODE_CATALOG.map((item) => {
                  const IconComponent = item.icon;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => handleAddNode(item)}
                      className="w-full px-4 py-3 flex items-center gap-3 hover:bg-purple-600/20 text-left transition-colors group cursor-pointer"
                    >
                      <IconComponent
                        className="w-4 h-4 shrink-0 transition-transform group-hover:scale-110"
                        style={{ color: item.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-[11px] font-bold tracking-wider truncate"
                          style={{
                            color: item.type === 'LIVE_MONITOR' ? '#22d3ee' : '#f4f4f5',
                          }}
                        >
                          {item.label}
                        </div>
                        {!isSupportedRuntimeNodeType(item.type) && (
                          <div className="text-[9px] text-amber-400/80 uppercase tracking-wider">
                            Skip saat runtime
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* FLOATING DEVICE PREVIEW OVERLAY (Local Preview Only, Never Saved to DB) */}
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="hidden lg:flex flex-col items-center absolute top-5 right-5 z-20 pointer-events-auto"
          >
            <div
              className={`relative rounded-2xl border-2 border-purple-500/40 bg-[#0d0d12] overflow-hidden shadow-[0_0_30px_rgba(0,0,0,0.8)] transition-all duration-300 flex flex-col items-center justify-center ${
                previewOrientation === 'PORTRAIT'
                  ? 'w-[210px] h-[360px]'
                  : 'w-[320px] h-[200px]'
              }`}
            >
              <CanvasNodePreview
                eventCode={kode}
                selectedNode={selectedNode}
                orientation={previewOrientation}
                eventTitle={eventTitle}
                eventDesc={eventDesc}
                identityConfig={identityConfig}
                outputConfig={outputConfig}
                screenConfig={screenConfig}
                guestDownloadConfig={guestDownloadConfig}
                concepts={previewConcepts}
                conceptAnimNonce={conceptAnimNonce}
                onReplayConceptAnimation={() => setConceptAnimNonce((n) => n + 1)}
                onToast={showToast}
              />
            </div>

            {/* Toggle Portrait / Landscape (Local Only) */}
            <div className="mt-2 flex items-center bg-[#18181d] border border-white/10 rounded-full p-0.5 shadow-lg">
              <button
                type="button"
                onClick={() => setPreviewOrientation('PORTRAIT')}
                className={`px-2.5 py-1 rounded-full text-[9px] font-bold tracking-wider transition-all cursor-pointer ${
                  previewOrientation === 'PORTRAIT'
                    ? 'bg-purple-600 text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                PORTRAIT
              </button>
              <button
                type="button"
                onClick={() => setPreviewOrientation('LANDSCAPE')}
                className={`px-2.5 py-1 rounded-full text-[9px] font-bold tracking-wider transition-all cursor-pointer ${
                  previewOrientation === 'LANDSCAPE'
                    ? 'bg-purple-600 text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                LANDSCAPE
              </button>
            </div>
          </div>

          {/* FLOATING BOTTOM-LEFT ZOOM & LOCK CONTROLS */}
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute bottom-6 left-5 z-20 flex flex-col bg-[#1c1c21]/95 border border-white/10 rounded-xl overflow-hidden shadow-xl"
          >
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(z + 0.15, 2.0))}
              title="Zoom In"
              className="p-2.5 hover:bg-white/10 text-zinc-300 hover:text-white border-b border-white/10 transition-colors cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(z - 0.15, 0.4))}
              title="Zoom Out"
              className="p-2.5 hover:bg-white/10 text-zinc-300 hover:text-white border-b border-white/10 transition-colors cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleFitView}
              title="Reset View"
              className="p-2.5 hover:bg-white/10 text-zinc-300 hover:text-white border-b border-white/10 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsLocked((prev) => {
                  const nextLocked = !prev;
                  showToast(nextLocked ? 'Canvas locked' : 'Canvas unlocked');
                  return nextLocked;
                });
              }}
              title={isLocked ? 'Unlock Canvas' : 'Lock Canvas'}
              className={`p-2.5 transition-colors cursor-pointer ${
                isLocked
                  ? 'bg-purple-600/30 text-purple-400'
                  : 'hover:bg-white/10 text-zinc-300 hover:text-white'
              }`}
            >
              {isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            </button>
          </div>

          {/* TRANSFORMABLE LAYER: EDGES (SVG) + NODES */}
          <div
            className="absolute inset-0 origin-top-left"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            }}
          >
            <svg className="w-[4000px] h-[4000px] absolute top-0 left-0 pointer-events-none overflow-visible">
              <defs>
                <filter id="cableGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>

              {edges.map((edge) => {
                const sourceNode = nodes.find((n) => n.id === edge.source);
                const targetNode = nodes.find((n) => n.id === edge.target);
                if (!sourceNode || !targetNode) return null;

                const x1 = sourceNode.x + NODE_WIDTH / 2;
                const y1 = sourceNode.y + NODE_HEIGHT;
                const x2 = targetNode.x + NODE_WIDTH / 2;
                const y2 = targetNode.y;

                const pathData = getBezierPath(x1, y1, x2, y2);

                return (
                  <g
                    key={edge.id}
                    onDoubleClick={(e) => handleEdgeDoubleClick(e, edge.id)}
                    className="pointer-events-auto cursor-pointer group"
                  >
                    <path d={pathData} fill="none" stroke="transparent" strokeWidth="18" />
                    <path
                      d={pathData}
                      fill="none"
                      stroke="#d946ef"
                      strokeWidth="4"
                      strokeLinecap="round"
                      filter="url(#cableGlow)"
                      className="animated-cable group-hover:stroke-rose-400 transition-colors"
                    />
                  </g>
                );
              })}

              {connectingFrom &&
                (() => {
                  const fromNode = nodes.find((n) => n.id === connectingFrom.nodeId);
                  if (!fromNode) return null;
                  const startX = fromNode.x + NODE_WIDTH / 2;
                  const startY =
                    connectingFrom.portType === 'bottom'
                      ? fromNode.y + NODE_HEIGHT
                      : fromNode.y;
                  const pathData = getBezierPath(
                    startX,
                    startY,
                    mouseCanvasPos.x,
                    mouseCanvasPos.y
                  );
                  return (
                    <path
                      d={pathData}
                      fill="none"
                      stroke="#a855f7"
                      strokeWidth="3.5"
                      strokeDasharray="6 6"
                    />
                  );
                })()}
            </svg>

            {nodes.map((node) => {
              const isSelected = node.id === selectedNodeId;
              const isSupported = isSupportedRuntimeNodeType(node.type);
              return (
                <div
                  key={node.id}
                  onMouseDown={(e) => handleNodeMouseDown(e, node)}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: NODE_WIDTH,
                    height: NODE_HEIGHT,
                    borderColor: isSelected ? node.color : `${node.color}55`,
                    boxShadow: isSelected
                      ? `0 0 28px ${node.color}40, inset 0 0 18px ${node.color}18`
                      : '0 10px 25px rgba(0,0,0,0.6)',
                  }}
                  className={`absolute rounded-2xl bg-[#16161b]/95 backdrop-blur-md border-2 flex flex-col items-center justify-center px-4 text-center transition-shadow cursor-pointer ${
                    isSelected ? 'z-10' : 'z-0 hover:border-white/40'
                  }`}
                >
                  <div
                    onMouseDown={(e) => handlePortMouseDown(e, node.id, 'top')}
                    onMouseUp={(e) => handlePortMouseUp(e, node.id)}
                    title="Input Port (Drag to connect)"
                    style={{ borderColor: node.color }}
                    className="w-3.5 h-3.5 rounded-full bg-[#101014] border-2 absolute -top-2 left-1/2 -translate-x-1/2 hover:scale-125 transition-transform cursor-crosshair"
                  />

                  <h3 className="text-xs font-extrabold tracking-wider text-white leading-snug">
                    {node.label}
                  </h3>
                  <span
                    style={{ color: node.color }}
                    className="text-[10px] font-bold tracking-widest mt-1.5 uppercase"
                  >
                    {node.subtitle}
                  </span>
                  {node.type === 'POST_PROCESSING' &&
                    (() => {
                      const pp = normalizePostProcessingSettings(node.settings);
                      const isActive =
                        pp.beautyEnabled || pp.filtersEnabled || pp.postProcEnabled;
                      const badgeLabel = !isActive
                        ? 'Nonaktif'
                        : pp.postProcEnabled && pp.dropletPath
                          ? `Aktif: ${pp.dropletPath.split(/[/\\]/).pop()}`
                          : pp.filtersEnabled
                            ? `Filter: ${pp.activeFilter}`
                            : 'Beauty Filter Aktif';
                      return (
                        <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#241f31] border border-[#3e3454] text-[9px] text-zinc-200 max-w-full">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              isActive ? 'bg-emerald-400' : 'bg-zinc-500'
                            }`}
                          />
                          <span className="truncate">{badgeLabel}</span>
                        </div>
                      );
                    })()}
                  {!isSupported && (
                    <span className="mt-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[8px] font-bold tracking-wider text-amber-300 uppercase">
                      Skip at Runtime
                    </span>
                  )}

                  <div
                    onMouseDown={(e) => handlePortMouseDown(e, node.id, 'bottom')}
                    onMouseUp={(e) => handlePortMouseUp(e, node.id)}
                    title="Output Port (Drag to connect)"
                    style={{ borderColor: node.color }}
                    className="w-3.5 h-3.5 rounded-full bg-[#101014] border-2 absolute -bottom-2 left-1/2 -translate-x-1/2 hover:scale-125 transition-transform cursor-crosshair"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* ---------- RIGHT SIDEBAR: NODE SETTINGS / SUMMARY ---------- */}
        <aside className="w-80 lg:w-96 h-full min-h-0 bg-[#131317] border-l border-white/10 flex flex-col z-20 shrink-0 overflow-hidden">
          {selectedNode?.type === 'CONCEPT_SELECTION' && selectedConceptSettings ? (
            <ConceptSelectionSidebar
              eventCode={kode || ''}
              nodeLabel={selectedNode.label}
              nodeColor={selectedNode.color}
              settings={selectedConceptSettings}
              conceptsCount={conceptsCount}
              onChange={updateSelectedNodeSettings}
              onReplayAnimation={() => setConceptAnimNonce((n) => n + 1)}
              onDeleteNode={() => handleDeleteNode(selectedNode.id)}
              onToast={showToast}
            />
          ) : selectedNode?.type === 'POST_PROCESSING' &&
            selectedPostProcessingSettings ? (
            <PostProcessingSidebar
              nodeLabel={selectedNode.label}
              nodeColor={selectedNode.color}
              settings={selectedPostProcessingSettings}
              onChange={updateSelectedNodeSettings}
              onDeleteNode={() => handleDeleteNode(selectedNode.id)}
              onTestFlow={handleTestPostProcessingFlow}
              onToast={showToast}
            />
          ) : selectedNode && selectedLinkInfo ? (
            <>
              <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between shrink-0">
                <span className="text-[11px] font-bold tracking-widest text-zinc-400 uppercase">
                  {selectedNode.label}
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteNode(selectedNode.id)}
                  title="Delete Node"
                  className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto purple-scrollbar p-6 space-y-5">
                <div className="flex items-center gap-2.5">
                  <SelectedIcon
                    className="w-5 h-5 shrink-0"
                    style={{ color: selectedNode.color }}
                  />
                  <h2 className="text-sm font-bold tracking-wider text-white">
                    {selectedNode.label}
                  </h2>
                </div>

                <div className="rounded-xl bg-[#18181f] border border-white/10 p-3.5 text-xs text-zinc-300 leading-relaxed">
                  {selectedLinkInfo.description}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold tracking-wider text-purple-400 uppercase">
                      RINGKASAN KONFIGURASI (READ-ONLY)
                    </span>
                    <span className="text-[9px] px-2 py-0.5 rounded bg-white/5 border border-white/10 text-zinc-400">
                      Source: Settings
                    </span>
                  </div>
                  {renderNodeSettingsSummary(selectedNode)}
                </div>

                {settingsTargetHref && (
                  <Link
                    href={settingsTargetHref}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#9d4edd] to-[#7b2cbf] hover:opacity-95 text-white text-[11px] font-bold tracking-wider flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(157,78,221,0.35)] transition"
                  >
                    <span>{selectedLinkInfo.label}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                )}

                <p className="text-[11px] text-zinc-500 leading-relaxed pt-2 border-t border-white/10">
                  Catatan: Menghapus node di Interactive Flow tidak akan menghapus pengaturan pada menu Settings. Jangan lupa klik <strong>Save</strong> di pojok kanan atas setelah mengubah alur node/kabel.
                </p>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-zinc-500">
              <Sliders className="w-10 h-10 mb-3 text-purple-500/40" />
              <p className="text-xs font-bold tracking-wider text-zinc-300">
                NO NODE SELECTED
              </p>
              <p className="text-xs mt-1.5">
                Klik salah satu node di canvas untuk melihat ringkasan konfigurasi dan menuju menu Settings terkait.
              </p>
            </div>
          )}
        </aside>
      </div>

      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1e1e26] border border-purple-500/50 text-white px-4 py-3 rounded-xl shadow-[0_0_25px_rgba(168,85,247,0.4)] flex items-center gap-2.5 text-xs font-medium">
          <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
