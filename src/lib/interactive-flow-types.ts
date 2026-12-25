export type FlowNodeType =
  | "CUSTOM_UI"
  | "QR_BOOTH"
  | "LIVE_MONITOR"
  | "LAUNCH_SCREEN"
  | "CONCEPT_SELECTION"
  | "TEMPLATE_SELECTION"
  | "AI_CONVERSATIONAL"
  | "CAMERA_CAPTURE"
  | "SCREEN_KONVENSIONAL"
  | "AI_PROCESSING"
  | "POST_PROCESSING"
  | "RESULT_SCREEN"
  | "GALLERY_SCREEN"
  | "PAYMENT_QRIS"
  | "SWITCH_ROUTER"
  | "IMAGE_EDITOR"
  | "FORM_EDITOR"
  | "CHECK_IN"
  | "REGISTRATION"
  | "QUIZ_EDITOR";

export interface FlowNode {
  id: string;
  type: FlowNodeType | string;
  label: string;
  subtitle: string;
  color: string;
  x: number;
  y: number;
  settings: Record<string, string | number | boolean | undefined>;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
}

export interface InteractiveFlowGlobalSettings {
  boothTitle: string;
  cameraDevice: string;
  printerName: string;
  qrServerUrl: string;
  kioskMode: boolean;
}

export interface InteractiveFlowApiResponse {
  ok: boolean;
  error?: string;
  hasSavedFlow?: boolean;
  flow?: {
    nodes: FlowNode[];
    edges: FlowEdge[];
    globalSettings: InteractiveFlowGlobalSettings;
  };
}

export const SUPPORTED_RUNTIME_NODE_TYPES = new Set<string>([
  "LAUNCH_SCREEN",
  "CONCEPT_SELECTION",
  "TEMPLATE_SELECTION",
  "CAMERA_CAPTURE",
  "SCREEN_KONVENSIONAL",
  "AI_PROCESSING",
  "POST_PROCESSING",
  "RESULT_SCREEN",
  "GALLERY_SCREEN",
]);

export function isSupportedRuntimeNodeType(type: string): boolean {
  return SUPPORTED_RUNTIME_NODE_TYPES.has(type);
}

export const DEFAULT_FLOW_NODES: FlowNode[] = [
  {
    id: "node-1",
    type: "LAUNCH_SCREEN",
    label: "LAUNCH SCREEN",
    subtitle: "CORE STEP",
    color: "#3b82f6",
    x: 410,
    y: 60,
    settings: {},
  },
  {
    id: "node-2",
    type: "CONCEPT_SELECTION",
    label: "CONCEPT SELECTION",
    subtitle: "CONCEPT SELECT",
    color: "#ec4899",
    x: 280,
    y: 255,
    settings: {},
  },
  {
    id: "node-3",
    type: "CAMERA_CAPTURE",
    label: "CAMERA / CAPTURE",
    subtitle: "CORE STEP",
    color: "#f43f5e",
    x: 225,
    y: 475,
    settings: {},
  },
  {
    id: "node-4",
    type: "AI_PROCESSING",
    label: "AI PROCESSING",
    subtitle: "CORE STEP",
    color: "#6366f1",
    x: 360,
    y: 695,
    settings: {},
  },
  {
    id: "node-5",
    type: "RESULT_SCREEN",
    label: "RESULT SCREEN",
    subtitle: "CORE STEP",
    color: "#10b981",
    x: 685,
    y: 730,
    settings: {},
  },
];

export const DEFAULT_FLOW_EDGES: FlowEdge[] = [
  { id: "edge-1", source: "node-1", target: "node-2" },
  { id: "edge-2", source: "node-2", target: "node-3" },
  { id: "edge-3", source: "node-3", target: "node-4" },
  { id: "edge-4", source: "node-4", target: "node-5" },
];

export const DEFAULT_INTERACTIVE_GLOBAL_SETTINGS: InteractiveFlowGlobalSettings = {
  boothTitle: "ARTBOOTH STUDIO",
  cameraDevice: "Canon EOS R5 (USB Tether)",
  printerName: "DNP DS620A Thermal",
  qrServerUrl: "https://artbooth.live/s/",
  kioskMode: true,
};

export function normalizeFlowNodes(raw: unknown): FlowNode[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const normalized: FlowNode[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id.trim() : "";
    const type = typeof obj.type === "string" ? obj.type.trim().toUpperCase() : "";
    if (!id || !type || seen.has(id)) continue;

    seen.add(id);
    const label =
      typeof obj.label === "string" && obj.label.trim()
        ? obj.label.trim().slice(0, 80)
        : type;
    const subtitle =
      typeof obj.subtitle === "string" && obj.subtitle.trim()
        ? obj.subtitle.trim().slice(0, 60)
        : "STEP";
    const color =
      typeof obj.color === "string" && /^#[0-9a-f]{3,8}$/i.test(obj.color.trim())
        ? obj.color.trim()
        : "#a855f7";
    const x = Number.isFinite(Number(obj.x)) ? Math.round(Number(obj.x)) : 200;
    const y = Number.isFinite(Number(obj.y)) ? Math.round(Number(obj.y)) : 120;
    const settings =
      obj.settings && typeof obj.settings === "object" && !Array.isArray(obj.settings)
        ? (obj.settings as Record<string, string | number | boolean | undefined>)
        : {};

    normalized.push({ id, type, label, subtitle, color, x, y, settings });
  }

  return normalized;
}

export function normalizeFlowEdges(
  raw: unknown,
  validNodeIds: Set<string>
): FlowEdge[] {
  if (!Array.isArray(raw)) return [];
  const seenEdges = new Set<string>();
  const normalized: FlowEdge[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const source = typeof obj.source === "string" ? obj.source.trim() : "";
    const target = typeof obj.target === "string" ? obj.target.trim() : "";
    if (
      !source ||
      !target ||
      source === target ||
      !validNodeIds.has(source) ||
      !validNodeIds.has(target)
    ) {
      continue;
    }

    const pairKey = `${source}->${target}`;
    if (seenEdges.has(pairKey)) continue;
    seenEdges.add(pairKey);

    const id =
      typeof obj.id === "string" && obj.id.trim()
        ? obj.id.trim()
        : `edge-${source}-${target}`;

    normalized.push({ id, source, target });
  }

  return normalized;
}

export function normalizeInteractiveGlobalSettings(
  raw: unknown
): InteractiveFlowGlobalSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_INTERACTIVE_GLOBAL_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    boothTitle:
      typeof obj.boothTitle === "string" && obj.boothTitle.trim()
        ? obj.boothTitle.trim().slice(0, 100)
        : DEFAULT_INTERACTIVE_GLOBAL_SETTINGS.boothTitle,
    cameraDevice:
      typeof obj.cameraDevice === "string" && obj.cameraDevice.trim()
        ? obj.cameraDevice.trim().slice(0, 120)
        : DEFAULT_INTERACTIVE_GLOBAL_SETTINGS.cameraDevice,
    printerName:
      typeof obj.printerName === "string" && obj.printerName.trim()
        ? obj.printerName.trim().slice(0, 120)
        : DEFAULT_INTERACTIVE_GLOBAL_SETTINGS.printerName,
    qrServerUrl:
      typeof obj.qrServerUrl === "string" && obj.qrServerUrl.trim()
        ? obj.qrServerUrl.trim().slice(0, 200)
        : DEFAULT_INTERACTIVE_GLOBAL_SETTINGS.qrServerUrl,
    kioskMode:
      typeof obj.kioskMode === "boolean"
        ? obj.kioskMode
        : DEFAULT_INTERACTIVE_GLOBAL_SETTINGS.kioskMode,
  };
}

/**
 * Resolves the first executable node in the flow graph.
 * Prefers a root node (no incoming edge), walking forward past skipped node types.
 */
export function resolveStartNode(
  nodes: FlowNode[],
  edges: FlowEdge[]
): FlowNode | null {
  if (nodes.length === 0) return null;

  const incomingTargets = new Set(edges.map((e) => e.target));
  const rootCandidates = nodes.filter((n) => !incomingTargets.has(n.id));
  const startCandidate =
    rootCandidates.find((n) => n.type === "LAUNCH_SCREEN") ??
    rootCandidates[0] ??
    nodes[0];

  if (!startCandidate) return null;
  if (isSupportedRuntimeNodeType(startCandidate.type)) {
    return startCandidate;
  }

  return (
    resolveNextExecutableNode(startCandidate.id, nodes, edges) ??
    nodes.find((n) => isSupportedRuntimeNodeType(n.type)) ??
    null
  );
}

/**
 * Walks outgoing edges from `currentNodeId`, skipping any node whose type
 * is not yet active/configured at runtime, returning the next executable node.
 */
export function resolveNextExecutableNode(
  currentNodeId: string,
  nodes: FlowNode[],
  edges: FlowEdge[]
): FlowNode | null {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const visited = new Set<string>([currentNodeId]);
  const queue: string[] = edges
    .filter((e) => e.source === currentNodeId)
    .map((e) => e.target);

  while (queue.length > 0) {
    const nextId = queue.shift()!;
    if (visited.has(nextId)) continue;
    visited.add(nextId);

    const candidate = nodeMap.get(nextId);
    if (!candidate) continue;

    if (isSupportedRuntimeNodeType(candidate.type)) {
      return candidate;
    }

    for (const edge of edges) {
      if (edge.source === candidate.id && !visited.has(edge.target)) {
        queue.push(edge.target);
      }
    }
  }

  return null;
}

export interface FlowConnectionReport {
  hasUnconnectedNodes: boolean;
  isolatedNodes: FlowNode[];
  disconnectedNodes: FlowNode[];
  unconnectedNodes: FlowNode[];
}

/**
 * Checks whether all nodes in the interactive flow graph are connected by cables
 * into a single continuous flow (when there are 2 or more nodes).
 */
export function analyzeFlowConnections(
  nodes: FlowNode[],
  edges: FlowEdge[]
): FlowConnectionReport {
  if (nodes.length <= 1) {
    return {
      hasUnconnectedNodes: false,
      isolatedNodes: [],
      disconnectedNodes: [],
      unconnectedNodes: [],
    };
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  const adjacency = new Map<string, Set<string>>();
  for (const id of nodeIds) {
    adjacency.set(id, new Set());
  }

  for (const edge of edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target) || edge.source === edge.target) {
      continue;
    }
    adjacency.get(edge.source)?.add(edge.target);
    adjacency.get(edge.target)?.add(edge.source);
  }

  const isolatedNodes = nodes.filter(
    (node) => (adjacency.get(node.id)?.size ?? 0) === 0
  );
  const isolatedIds = new Set(isolatedNodes.map((n) => n.id));

  // Anchor connectivity check on the root/start node (preferring LAUNCH_SCREEN or a connected node)
  const incomingTargets = new Set(
    edges.filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target)).map((e) => e.target)
  );
  const anchorNode =
    nodes.find((n) => n.type === "LAUNCH_SCREEN" && !isolatedIds.has(n.id)) ??
    nodes.find((n) => !incomingTargets.has(n.id) && !isolatedIds.has(n.id)) ??
    nodes.find((n) => !isolatedIds.has(n.id)) ??
    nodes[0];

  const reachableFromAnchor = new Set<string>();
  if (anchorNode && !isolatedIds.has(anchorNode.id)) {
    const queue: string[] = [anchorNode.id];
    reachableFromAnchor.add(anchorNode.id);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const neighbor of adjacency.get(curr) ?? []) {
        if (!reachableFromAnchor.has(neighbor)) {
          reachableFromAnchor.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
  }

  const disconnectedNodes = nodes.filter(
    (node) => !isolatedIds.has(node.id) && !reachableFromAnchor.has(node.id)
  );

  const unconnectedSet = new Set([
    ...isolatedNodes.map((n) => n.id),
    ...disconnectedNodes.map((n) => n.id),
  ]);
  const unconnectedNodes = nodes.filter((n) => unconnectedSet.has(n.id));

  return {
    hasUnconnectedNodes: unconnectedNodes.length > 0,
    isolatedNodes,
    disconnectedNodes,
    unconnectedNodes,
  };
}

export type ConceptSelectorStyle = "carousel" | "grid";
export type ConceptAspectRatio = "2:3" | "3:4" | "1:1" | "9:16";
export type ConceptCornerRounding = "sharp" | "round" | "smooth" | "pill";
export type ConceptBgType = "default" | "color" | "image" | "video";
export type ConceptAnimationIn = "flip3d" | "fadein" | "leftright" | "zoomout";
export type ConceptAnimationOut = "split" | "fade";
export type ConceptEventDescPosition = "hidden" | "top" | "bottom";

export interface ConceptSelectionNodeSettings {
  autoRandom: boolean;
  showFullscreen: boolean;
  showGallery: boolean;
  selectorStyle: ConceptSelectorStyle;
  gridColumns: number;
  cardWidth: number;
  aspectRatio: ConceptAspectRatio;
  cornerRounding: ConceptCornerRounding;
  bgType: ConceptBgType;
  bgColor: string;
  bgImageUrl: string;
  bgImageName: string;
  bgVideoUrl: string;
  bgVideoName: string;
  dimmerOpacity: number;
  animationEnabled: boolean;
  animationIn: ConceptAnimationIn;
  animationOut: ConceptAnimationOut;
  eventDescPosition: ConceptEventDescPosition;
}

export const DEFAULT_CONCEPT_SELECTION_SETTINGS: ConceptSelectionNodeSettings = {
  autoRandom: false,
  showFullscreen: true,
  showGallery: false,
  selectorStyle: "carousel",
  gridColumns: 4,
  cardWidth: 260,
  aspectRatio: "2:3",
  cornerRounding: "smooth",
  bgType: "default",
  bgColor: "#09090b",
  bgImageUrl: "",
  bgImageName: "",
  bgVideoUrl: "",
  bgVideoName: "",
  dimmerOpacity: 25,
  animationEnabled: true,
  animationIn: "flip3d",
  animationOut: "split",
  eventDescPosition: "hidden",
};

export function normalizeConceptSelectionSettings(
  raw: unknown
): ConceptSelectionNodeSettings {
  const def = DEFAULT_CONCEPT_SELECTION_SETTINGS;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...def };
  }
  const obj = raw as Record<string, unknown>;
  const boolVal = (v: unknown, fb: boolean) =>
    typeof v === "boolean" ? v : fb;
  const numRange = (v: unknown, min: number, max: number, fb: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fb;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  const choice = <T extends string>(
    v: unknown,
    allowed: readonly T[],
    fb: T
  ): T => (allowed.includes(v as T) ? (v as T) : fb);

  let bgColor = def.bgColor;
  if (typeof obj.bgColor === "string") {
    let clean = obj.bgColor.trim();
    if (!clean.startsWith("#")) clean = `#${clean}`;
    if (/^#[0-9a-f]{6}$/i.test(clean)) {
      bgColor = clean.toLowerCase();
    }
  }

  return {
    autoRandom: boolVal(obj.autoRandom, def.autoRandom),
    showFullscreen: boolVal(obj.showFullscreen, def.showFullscreen),
    showGallery: boolVal(obj.showGallery, def.showGallery),
    selectorStyle: choice(
      obj.selectorStyle,
      ["carousel", "grid"] as const,
      def.selectorStyle
    ),
    gridColumns: numRange(obj.gridColumns, 2, 6, def.gridColumns),
    cardWidth: numRange(obj.cardWidth, 140, 420, def.cardWidth),
    aspectRatio: choice(
      obj.aspectRatio,
      ["2:3", "3:4", "1:1", "9:16"] as const,
      def.aspectRatio
    ),
    cornerRounding: choice(
      obj.cornerRounding,
      ["sharp", "round", "smooth", "pill"] as const,
      def.cornerRounding
    ),
    bgType: choice(
      obj.bgType,
      ["default", "color", "image", "video"] as const,
      def.bgType
    ),
    bgColor,
    bgImageUrl:
      typeof obj.bgImageUrl === "string" ? obj.bgImageUrl.trim().slice(0, 500) : "",
    bgImageName:
      typeof obj.bgImageName === "string" ? obj.bgImageName.trim().slice(0, 120) : "",
    bgVideoUrl:
      typeof obj.bgVideoUrl === "string" ? obj.bgVideoUrl.trim().slice(0, 500) : "",
    bgVideoName:
      typeof obj.bgVideoName === "string" ? obj.bgVideoName.trim().slice(0, 120) : "",
    dimmerOpacity: numRange(obj.dimmerOpacity, 0, 90, def.dimmerOpacity),
    animationEnabled: boolVal(obj.animationEnabled, def.animationEnabled),
    animationIn: choice(
      obj.animationIn,
      ["flip3d", "fadein", "leftright", "zoomout"] as const,
      def.animationIn
    ),
    animationOut: choice(
      obj.animationOut,
      ["split", "fade"] as const,
      def.animationOut
    ),
    eventDescPosition: choice(
      obj.eventDescPosition,
      ["hidden", "top", "bottom"] as const,
      def.eventDescPosition
    ),
  };
}

export type PostProcessingFilterPreset =
  | "Warm Vintage"
  | "B&W Classic"
  | "Cyber Glow";

export interface PostProcessingNodeSettings {
  beautyEnabled: boolean;
  beautyApplyDuringCountdown: boolean;
  beautySmoothness: number;
  beautyBrightness: number;
  beautySharpness: number;
  filtersEnabled: boolean;
  activeFilter: PostProcessingFilterPreset;
  postProcEnabled: boolean;
  dropletPath: string;
  triggerApp: string;
  triggerUrl: string;
  apiUrl: string;
  apiPassword: string;
  apiExampleUrl: string;
}

export const DEFAULT_POST_PROCESSING_SETTINGS: PostProcessingNodeSettings = {
  beautyEnabled: true,
  beautyApplyDuringCountdown: true,
  beautySmoothness: 65,
  beautyBrightness: 30,
  beautySharpness: 45,
  filtersEnabled: true,
  activeFilter: "Warm Vintage",
  postProcEnabled: true,
  dropletPath: "Droplet_Efek_Konvensional.exe",
  triggerApp: "",
  triggerUrl: "",
  apiUrl: "http://localhost:1500/api/[action]?password=[password]",
  apiPassword: "4UfhKpT3dXsXTaZ",
  apiExampleUrl: "http://localhost:1500/api/start?mode=print&password=4UfhKpT3dXsXTaZ",
};

export function normalizePostProcessingSettings(
  raw: unknown
): PostProcessingNodeSettings {
  const def = DEFAULT_POST_PROCESSING_SETTINGS;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...def };
  }
  const obj = raw as Record<string, unknown>;
  const boolVal = (v: unknown, fb: boolean) =>
    typeof v === "boolean" ? v : fb;
  const numRange = (v: unknown, min: number, max: number, fb: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fb;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  const strVal = (v: unknown, fb: string, maxLen = 300) =>
    typeof v === "string" ? v.trim().slice(0, maxLen) : fb;

  return {
    beautyEnabled: boolVal(obj.beautyEnabled, def.beautyEnabled),
    beautyApplyDuringCountdown: boolVal(
      obj.beautyApplyDuringCountdown,
      def.beautyApplyDuringCountdown
    ),
    beautySmoothness: numRange(obj.beautySmoothness, 0, 100, def.beautySmoothness),
    beautyBrightness: numRange(obj.beautyBrightness, 0, 100, def.beautyBrightness),
    beautySharpness: numRange(obj.beautySharpness, 0, 100, def.beautySharpness),
    filtersEnabled: boolVal(obj.filtersEnabled, def.filtersEnabled),
    activeFilter: (
      ["Warm Vintage", "B&W Classic", "Cyber Glow"] as const
    ).includes(obj.activeFilter as PostProcessingFilterPreset)
      ? (obj.activeFilter as PostProcessingFilterPreset)
      : def.activeFilter,
    postProcEnabled: boolVal(obj.postProcEnabled, def.postProcEnabled),
    dropletPath:
      typeof obj.dropletPath === "string"
        ? obj.dropletPath.trim().slice(0, 300)
        : def.dropletPath,
    triggerApp: strVal(obj.triggerApp, def.triggerApp, 300),
    triggerUrl: strVal(obj.triggerUrl, def.triggerUrl, 300),
    apiUrl: strVal(obj.apiUrl, def.apiUrl, 300) || def.apiUrl,
    apiPassword: strVal(obj.apiPassword, def.apiPassword, 120) || def.apiPassword,
    apiExampleUrl:
      strVal(obj.apiExampleUrl, def.apiExampleUrl, 300) || def.apiExampleUrl,
  };
}

export interface NodeSettingsLinkInfo {
  label: string;
  description: string;
  hrefSuffix: string | null;
  isSupportedAtRuntime: boolean;
}

export function getNodeSettingsLinkInfo(nodeType: string): NodeSettingsLinkInfo {
  switch (nodeType) {
    case "LAUNCH_SCREEN":
      return {
        label: "Edit di Event Identity & UI",
        description:
          "Tampilan Launch Screen (background, logo, teks, tombol, dimmer, auto-reset) diatur terpusat di menu Event Identity & UI.",
        hrefSuffix: "?menu=identity",
        isSupportedAtRuntime: true,
      };
    case "SCREEN_KONVENSIONAL":
      return {
        label: "Edit di Screen Konvensional",
        description:
          "Mode capture konvensional (Photo/GIF/Boomerang/Video, orientasi, rasio, countdown, flash, thumbnail) diatur di menu Screen Konvensional.",
        hrefSuffix: "?menu=screen",
        isSupportedAtRuntime: true,
      };
    case "RESULT_SCREEN":
      return {
        label: "Edit di Guest Download Page",
        description:
          "Pengaturan Result Screen & Guest Download Page (box size, tombol aksi, QR Code, print/regenerate/video, auto-save, background & dimmer) diatur di menu Guest Download Page.",
        hrefSuffix: "?menu=guest",
        isSupportedAtRuntime: true,
      };
    case "CONCEPT_SELECTION":
      return {
        label: "Kelola Daftar Konsep",
        description:
          "Atur tampilan Concept Selection (layout grid/carousel, ukuran kartu, rasio, background, animasi) langsung di sidebar ini. Daftar konsep AI dikelola di tab Concepts.",
        hrefSuffix: "/concepts",
        isSupportedAtRuntime: true,
      };
    case "TEMPLATE_SELECTION":
      return {
        label: "Edit di Output & Overlay (PNG)",
        description:
          "Menampilkan daftar pilihan Template Screen (template overlay yang dibintangi/favorit) saat kiosk mulai. Pengaturan daftar template & bintang ada di menu Output & Overlay (PNG) bagian Screen Overlay Template.",
        hrefSuffix: "?menu=output",
        isSupportedAtRuntime: true,
      };
    case "CAMERA_CAPTURE":
      return {
        label: "Edit di Camera Setup",
        description:
          "Layar pengambilan foto 'Strike a Pose' untuk AI Booth. Pengaturan kamera ada di menu Camera Setup.",
        hrefSuffix: "?menu=camera",
        isSupportedAtRuntime: true,
      };
    case "AI_PROCESSING":
      return {
        label: "Edit di Image Model Settings",
        description:
          "Menampilkan loading bar & persentase proses AI default sebelum Result Screen. Pengaturan model AI ada di menu Image Model Settings.",
        hrefSuffix: "?menu=model",
        isSupportedAtRuntime: true,
      };
    case "POST_PROCESSING":
      return {
        label: "Atur di Sidebar Kanan",
        description:
          "Node Post Processing menjalankan editing otomatis langsung di Webapp (Beauty Filter, Preset Filter/LUT, Droplet/Auto Engine, Triggers, dan API). Semua pengaturan dikonfigurasi langsung di sidebar kanan Interactive Flow.",
        hrefSuffix: null,
        isSupportedAtRuntime: true,
      };
    case "GALLERY_SCREEN":
      return {
        label: "Edit di Event Identity & UI",
        description:
          "Menampilkan galeri foto sesi event. Tombol Gallery di Launch Screen diatur di menu Event Identity & UI.",
        hrefSuffix: "?menu=identity",
        isSupportedAtRuntime: true,
      };
    default:
      return {
        label: "Pengaturan Belum Tersedia",
        description:
          "Settingan untuk node ini belum tersedia di menu Settings. Node tetap tersimpan di flow dan otomatis dilewati (skip) saat event berjalan.",
        hrefSuffix: null,
        isSupportedAtRuntime: false,
      };
  }
}
