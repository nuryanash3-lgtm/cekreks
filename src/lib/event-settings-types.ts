export type IdentityBackgroundType = "preset" | "image" | "video";

export interface DefaultVideoTemplate {
  id: string;
  label: string;
  url: string;
}

const DEFAULT_VIDEO_FILE_NAMES = [
  "video1.mp4",
  "video2.mp4",
  "video3.mp4",
  "video4.mp4",
  "video5.mp4",
  "video6.mp4",
  "video7.mp4",
  "video8.mp4",
] as const;

const DEFAULT_VIDEO_FILE_SET = new Set<string>(DEFAULT_VIDEO_FILE_NAMES);

export const R2_PUBLIC_BASE_URL = (
  process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
  process.env.R2_PUBLIC_URL ||
  ""
)
  .trim()
  .replace(/\/+$/, "");

export function buildDefaultVideoTemplateUrl(fileName: string): string {
  const cleanName = fileName.replace(/^\/+/, "");
  return R2_PUBLIC_BASE_URL
    ? `${R2_PUBLIC_BASE_URL}/templates/videos/${cleanName}`
    : `/templates/videos/${cleanName}`;
}

export const DEFAULT_VIDEO_TEMPLATES: DefaultVideoTemplate[] =
  DEFAULT_VIDEO_FILE_NAMES.map((fileName, idx) => ({
    id: `tpl-video-${idx + 1}`,
    label: `Video ${idx + 1}`,
    url: buildDefaultVideoTemplateUrl(fileName),
  }));

export const DEFAULT_VIDEO_TEMPLATE_URLS = new Set(
  DEFAULT_VIDEO_TEMPLATES.map((tpl) => tpl.url)
);

function extractDefaultVideoFileName(url: string): string | null {
  const trimmed = url.trim();
  const match = trimmed.match(/\/templates\/videos\/(video[1-8]\.mp4)$/i);
  if (!match) return null;
  const candidate = match[1].toLowerCase();
  return DEFAULT_VIDEO_FILE_SET.has(candidate) ? candidate : null;
}

export function isDefaultVideoTemplateUrl(url: string): boolean {
  if (DEFAULT_VIDEO_TEMPLATE_URLS.has(url)) {
    return true;
  }
  return extractDefaultVideoFileName(url) !== null;
}

export function resolveDefaultTemplateMediaUrl(url: string): string {
  const fileName = extractDefaultVideoFileName(url);
  if (!fileName) return url;
  if (
    R2_PUBLIC_BASE_URL &&
    (url.startsWith("/templates/videos/") ||
      /^https:\/\/[^/]+\.r2\.dev\/templates\/videos\//i.test(url))
  ) {
    return buildDefaultVideoTemplateUrl(fileName);
  }
  return url;
}

export interface CustomBackgroundMediaItem {
  id: string;
  url: string;
  type: "image" | "video";
  name: string;
  createdAt?: string;
}

export type LaunchLayoutType =
  | "launch-gallery"
  | "launch-only"
  | "custom-text"
  | "touch-anywhere";
export type AlignType = "left" | "center" | "right";
export type TitleVPosType = "top" | "center" | "bottom";
export type LogoPositionType = "top" | "below-title" | "bottom";
export type ButtonSizeType = "sm" | "md" | "lg";
export type ButtonWidthType = "auto" | "medium" | "wide" | "full";
export type ButtonShapeType = "sharp" | "rounded" | "pill" | "square";
export type ButtonPositionType = "below-title" | "bottom";
export type TitleFontType = "font-display" | "font-sans" | "font-mono" | "font-serif";
export type DescFontType = "font-sans" | "font-mono" | "font-display" | "font-editorial";

export interface EventIdentityConfig {
  autoReset: boolean;
  autoResetSeconds: number;
  backgroundType: IdentityBackgroundType;
  backgroundValue: string;
  backgroundName: string;
  customBackgrounds: CustomBackgroundMediaItem[];
  backgroundDimmer: number;

  // Launch Screen Visibility & Layout
  enableEventName: boolean;
  enableEventDesc: boolean;
  enableGalleryBtn: boolean;
  enableSettingsBtn: boolean;
  enableFullscreenBtn: boolean;
  launchLayout: LaunchLayoutType;
  customStartText: string;
  launchLabel: string;
  galleryLabel: string;

  // Event Name & Description Typography
  typographyEnabled: boolean;
  titleGlow: boolean;
  titleSize: number;
  titleFont: TitleFontType;
  titleVPos: TitleVPosType;
  titleAlign: AlignType;
  titleColor: string;
  titleOpacity: number;

  descSize: number;
  descFont: DescFontType;
  descSpacing: string;
  descAlign: AlignType;
  descColor: string;
  descOpacity: number;

  // Logo Configuration
  logoEnabled: boolean;
  logoUrl: string;
  logoSize: number;
  logoPos: LogoPositionType;
  logoAlign: AlignType;
  logoOpacity: number;

  // Buttons Styling & Shape
  buttonsEnabled: boolean;
  btnSize: ButtonSizeType;
  btnWidth: ButtonWidthType;
  btnShape: ButtonShapeType;
  btnPos: ButtonPositionType;
  btnGlow: boolean;
  primaryBg: string;
  primaryText: string;
  primaryOpacity: number;
  primaryBorder: number;
  secondaryBg: string;
  secondaryText: string;
  secondaryOpacity: number;

  // Security PIN Gate before Launch Screen
  securityPinEnabled: boolean;
  securityPin: string;
}

export const DEFAULT_EVENT_IDENTITY_CONFIG: EventIdentityConfig = {
  autoReset: true,
  autoResetSeconds: 60,
  backgroundType: "video",
  backgroundValue: buildDefaultVideoTemplateUrl("video1.mp4"),
  backgroundName: "Video 1",
  customBackgrounds: [],
  backgroundDimmer: 40,

  enableEventName: true,
  enableEventDesc: true,
  enableGalleryBtn: true,
  enableSettingsBtn: true,
  enableFullscreenBtn: true,
  launchLayout: "launch-gallery",
  customStartText: "TAP SCREEN TO START",
  launchLabel: "LAUNCH",
  galleryLabel: "GALLERY",

  typographyEnabled: true,
  titleGlow: true,
  titleSize: 36,
  titleFont: "font-display",
  titleVPos: "center",
  titleAlign: "center",
  titleColor: "#ffffff",
  titleOpacity: 100,

  descSize: 12,
  descFont: "font-sans",
  descSpacing: "0.15em",
  descAlign: "center",
  descColor: "#d1d5db",
  descOpacity: 85,

  logoEnabled: true,
  logoUrl: "",
  logoSize: 64,
  logoPos: "top",
  logoAlign: "center",
  logoOpacity: 100,

  buttonsEnabled: true,
  btnSize: "md",
  btnWidth: "medium",
  btnShape: "sharp",
  btnPos: "below-title",
  btnGlow: true,
  primaryBg: "#9333ea",
  primaryText: "#ffffff",
  primaryOpacity: 100,
  primaryBorder: 1,
  secondaryBg: "#121216",
  secondaryText: "#ffffff",
  secondaryOpacity: 80,

  securityPinEnabled: false,
  securityPin: "",
};

export type CaptureMode = "photo" | "gif" | "boomerang" | "video";
export type KonvensionalAspectRatio = "9:16" | "3:4" | "1:1" | "16:9";
export type KonvensionalRotation = "0" | "90" | "180" | "270";

export interface CameraImageFilters {
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  saturation: number;
  temp: number;
  hue: number;
  sharpen: number;
}

export const DEFAULT_CAMERA_IMAGE_FILTERS: CameraImageFilters = {
  exposure: 100,
  contrast: 100,
  highlights: 100,
  shadows: 100,
  saturation: 100,
  temp: 0,
  hue: 0,
  sharpen: 0,
};

export interface ScreenKonvensionalConfig {
  activeMode: CaptureMode;
  orientation: "portrait" | "landscape";
  aspectRatio: KonvensionalAspectRatio;
  showLive: boolean;
  cropLive: boolean;
  mirrorLive: boolean;
  rotation: KonvensionalRotation;
  autoTrigger: boolean;
  flashWhite: boolean;
  cancelBtn: boolean;
  useStartButton: boolean;
  syncTemplate: boolean;
  countdownColor: string;
  thumbnails: boolean;
  thumbPos: "bottom" | "right" | "top";
  headerText: string;
  showPngGuide: boolean;
  reviewBeforeProcess: boolean;
  whiteScreenFlash: boolean;
  cameraSourceId: string;
  cameraFilters: CameraImageFilters;
  modesEnabled: {
    photo: boolean;
    gif: boolean;
    boomerang: boolean;
    video: boolean;
  };
  photoSettings: {
    before1: number;
    beforeOther: number;
    preview: number;
    alsoGif: boolean;
  };
  gifSettings: {
    size: string;
    before1: number;
    beforeOther: number;
    preview: number;
    delay: number;
    reverse: boolean;
    photosToCapture: number;
  };
  boomSettings: {
    size: string;
    countdown: number;
    delay: number;
    duration: number;
  };
  videoSettings: {
    orientation: string;
    size: string;
    quality: number;
    type: "video" | "360";
    clips: number;
    countdown1: number;
    countdownOther: number;
    recordOnMotion: boolean;
    duration: number;
  };
}

export const DEFAULT_SCREEN_KONVENSIONAL_CONFIG: ScreenKonvensionalConfig = {
  activeMode: "photo",
  orientation: "portrait",
  aspectRatio: "9:16",
  showLive: true,
  cropLive: true,
  mirrorLive: true,
  rotation: "0",
  autoTrigger: true,
  flashWhite: true,
  cancelBtn: true,
  useStartButton: true,
  syncTemplate: true,
  countdownColor: "#fde047",
  thumbnails: true,
  thumbPos: "bottom",
  headerText: "Strike a Pose",
  showPngGuide: true,
  reviewBeforeProcess: false,
  whiteScreenFlash: true,
  cameraSourceId: "default",
  cameraFilters: { ...DEFAULT_CAMERA_IMAGE_FILTERS },
  modesEnabled: {
    photo: true,
    gif: false,
    boomerang: false,
    video: false,
  },
  photoSettings: {
    before1: 5,
    beforeOther: 3,
    preview: 2,
    alsoGif: false,
  },
  gifSettings: {
    size: "Regular (720x480)",
    before1: 5,
    beforeOther: 5,
    preview: 3,
    delay: 250,
    reverse: false,
    photosToCapture: 4,
  },
  boomSettings: {
    size: "Regular (720x480)",
    countdown: 5,
    delay: 24,
    duration: 2,
  },
  videoSettings: {
    orientation: "0 degrees",
    size: "1280x720",
    quality: 80,
    type: "video",
    clips: 1,
    countdown1: 5,
    countdownOther: 3,
    recordOnMotion: false,
    duration: 5,
  },
};

export const OUTPUT_ASPECT_RATIOS = [
  { ratio: "9:16", label: "PORTRAIT", width: 1080, height: 1920 },
  { ratio: "16:9", label: "LANDSCAPE", width: 1920, height: 1080 },
  { ratio: "2:3", label: "PHOTO PORTRAIT (4R)", width: 1205, height: 1795 },
  { ratio: "3:2", label: "PHOTO LANDSCAPE (4R)", width: 1795, height: 1205 },
  { ratio: "3:4", label: "ORIGINAL 3:4 (NO CROP)", width: 1200, height: 1600 },
  { ratio: "4:3", label: "ORIGINAL 4:3 (NO CROP)", width: 1600, height: 1200 },
] as const;

export type OutputAspectRatioPreset = (typeof OUTPUT_ASPECT_RATIOS)[number];
export type OutputAspectRatioValue = OutputAspectRatioPreset["ratio"];

export interface OverlayPhotoSlot {
  slotIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
}

export interface OutputOverlayTemplateItem {
  id: string;
  name: string;
  dimensions: string;
  url: string;
  source: "upload" | "editor";
  favorite?: boolean;
  createdAt?: string;
  photoSlots?: OverlayPhotoSlot[];
}

export interface EventOutputConfig {
  aspectRatio: OutputAspectRatioValue;
  ratioLabel: string;
  outputWidth: number;
  outputHeight: number;
  overlayUrl: string;
  overlayName: string;
  overlayDimensions: string;
  customOverlays: OutputOverlayTemplateItem[];
  photoSlots?: OverlayPhotoSlot[];
}

export const DEFAULT_EVENT_OUTPUT_CONFIG: EventOutputConfig = {
  aspectRatio: "2:3",
  ratioLabel: "PHOTO PORTRAIT (4R)",
  outputWidth: 1205,
  outputHeight: 1795,
  overlayUrl: "",
  overlayName: "",
  overlayDimensions: "",
  customOverlays: [],
};

export function getOutputRatioPreset(
  ratio: string
): OutputAspectRatioPreset | undefined {
  return OUTPUT_ASPECT_RATIOS.find((item) => item.ratio === ratio);
}

export function normalizeOverlayPhotoSlots(
  raw: unknown
): OverlayPhotoSlot[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const slots: OverlayPhotoSlot[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const x = Number(item.x);
    const y = Number(item.y);
    const width = Number(item.width);
    const height = Number(item.height);
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width <= 0 ||
      height <= 0
    ) {
      continue;
    }
    const rawIdx = Number(item.slotIndex);
    const slotIndex =
      Number.isFinite(rawIdx) && rawIdx >= 1
        ? Math.round(rawIdx)
        : slots.length + 1;
    const rotation = Number(item.rotation);
    slots.push({
      slotIndex,
      x: Math.max(0, Math.min(100, Number(x.toFixed(3)))),
      y: Math.max(0, Math.min(100, Number(y.toFixed(3)))),
      width: Math.max(0.5, Math.min(100, Number(width.toFixed(3)))),
      height: Math.max(0.5, Math.min(100, Number(height.toFixed(3)))),
      ...(Number.isFinite(rotation) && rotation !== 0
        ? { rotation: Number(rotation.toFixed(2)) }
        : {}),
    });
  }
  if (slots.length === 0) return [];
  return slots
    .sort((a, b) => a.slotIndex - b.slotIndex)
    .map((slot, idx) => ({ ...slot, slotIndex: idx + 1 }));
}

function normalizeCustomOverlays(raw: unknown): OutputOverlayTemplateItem[] {
  if (!Array.isArray(raw)) return [];
  const seenUrls = new Set<string>();
  const items: OutputOverlayTemplateItem[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const url =
      typeof item.url === "string"
        ? item.url.trim()
        : typeof item.dataUrl === "string"
          ? item.dataUrl.trim()
          : "";
    if (!url || seenUrls.has(url)) continue;

    seenUrls.add(url);
    const id =
      typeof item.id === "string" && item.id.trim() ? item.id.trim() : url;
    const name =
      typeof item.name === "string" && item.name.trim()
        ? item.name.trim().slice(0, 120)
        : "overlay_template.png";
    const dimensions =
      typeof item.dimensions === "string" ? item.dimensions.trim().slice(0, 60) : "";
    const source: "upload" | "editor" =
      item.source === "editor" ? "editor" : "upload";
    const favorite = Boolean(item.favorite);
    const createdAt =
      typeof item.createdAt === "string" ? item.createdAt : undefined;
    const photoSlots = normalizeOverlayPhotoSlots(item.photoSlots);

    items.push({
      id,
      name,
      dimensions,
      url,
      source,
      favorite,
      ...(createdAt ? { createdAt } : {}),
      ...(photoSlots ? { photoSlots } : {}),
    });
  }

  return items;
}

export function normalizeOutputConfig(raw: unknown): EventOutputConfig {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_EVENT_OUTPUT_CONFIG,
      customOverlays: [],
    };
  }

  const obj = raw as Record<string, unknown>;
  const rawRatio =
    typeof obj.aspectRatio === "string" ? obj.aspectRatio.trim() : "";
  const preset = getOutputRatioPreset(rawRatio) ?? getOutputRatioPreset(DEFAULT_EVENT_OUTPUT_CONFIG.aspectRatio)!;

  const rawWidth = Number(obj.outputWidth);
  const rawHeight = Number(obj.outputHeight);

  const outputWidth =
    Number.isFinite(rawWidth) && rawWidth >= 64 && rawWidth <= 10000
      ? Math.round(rawWidth)
      : preset.width;

  const outputHeight =
    Number.isFinite(rawHeight) && rawHeight >= 64 && rawHeight <= 10000
      ? Math.round(rawHeight)
      : preset.height;

  const overlayUrl =
    typeof obj.overlayUrl === "string" ? obj.overlayUrl.trim() : "";
  const overlayName =
    typeof obj.overlayName === "string" ? obj.overlayName.trim().slice(0, 120) : "";
  const overlayDimensions =
    typeof obj.overlayDimensions === "string"
      ? obj.overlayDimensions.trim().slice(0, 60)
      : "";
  const customOverlays = normalizeCustomOverlays(obj.customOverlays);
  const photoSlots = normalizeOverlayPhotoSlots(obj.photoSlots);

  return {
    aspectRatio: preset.ratio,
    ratioLabel: preset.label,
    outputWidth,
    outputHeight,
    overlayUrl,
    overlayName,
    overlayDimensions,
    customOverlays,
    ...(photoSlots ? { photoSlots } : {}),
  };
}

export interface EventConceptRecord {
  id: string;
  eventId: string;
  title: string;
  subtitle: string | null;
  conceptType: string;
  thumbnailUrl: string;
  referenceImageUrl: string | null;
  prompt: string;
  modelOverride: string;
  styleFilter: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
}

export interface EventConceptsApiResponse {
  ok: boolean;
  error?: string;
  concepts?: EventConceptRecord[];
  concept?: EventConceptRecord;
  hasSavedConcepts?: boolean;
}

export interface MasterConceptRecord {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  thumbnailUrl: string;
  referenceImages: string[];
  prompt: string;
  modelOverride: string;
  isActive: boolean;
  isPremium: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface MasterConceptsApiResponse {
  ok: boolean;
  error?: string;
  concepts?: MasterConceptRecord[];
  concept?: MasterConceptRecord;
}

export interface EventSettingsApiResponse {
  ok: boolean;
  error?: string;
  securityPinRequired?: boolean;
  event?: {
    id: string;
    code: string;
    title: string;
    description: string | null;
    isPublic: boolean;
  };
  settings?: {
    identityConfig: EventIdentityConfig;
    outputConfig: EventOutputConfig;
    screenEditorConfig?: ScreenKonvensionalConfig;
    guestDownloadConfig?: GuestDownloadConfig;
    printConfig?: PrintSettingsConfig;
  };
}

export type PrinterOrientation = "AUTO" | "PORTRAIT" | "LANDSCAPE";
export type PrintSharpeningLevel = "None" | "Low" | "Medium" | "High";

export interface PrinterDeviceConfig {
  name: string;
  paper: string;
  finish: string;
  orientation: PrinterOrientation;
  fineTuningEnabled: boolean;
  brightness: number;
  fade: number;
  scale: number;
  yOffset: number;
  xOffset: number;
}

export interface PrintSettingsConfig {
  enablePrinting: boolean;
  printAuto: boolean;
  showButton: boolean;
  bothPrinters: boolean;
  autorotate: boolean;
  limitPrints: boolean;
  perEvent: number;
  perSession: number;
  maxCopies: number;
  sharpening: PrintSharpeningLevel;
  printers: {
    main: PrinterDeviceConfig;
    secondary: PrinterDeviceConfig;
  };
}

export const DEFAULT_PRINT_SETTINGS_CONFIG: PrintSettingsConfig = {
  enablePrinting: true,
  printAuto: false,
  showButton: true,
  bothPrinters: false,
  autorotate: true,
  limitPrints: true,
  perEvent: 5000,
  perSession: 1,
  maxCopies: 6,
  sharpening: "Low",
  printers: {
    main: {
      name: "HiTi P525L",
      paper: "4x6 (10x15 cm)",
      finish: "Glossy",
      orientation: "AUTO",
      fineTuningEnabled: true,
      brightness: 0,
      fade: 0,
      scale: 0,
      yOffset: 0,
      xOffset: 0,
    },
    secondary: {
      name: "Canon PIXMA G500",
      paper: "4x6 (10x15 cm)",
      finish: "Glossy",
      orientation: "AUTO",
      fineTuningEnabled: false,
      brightness: 0,
      fade: 0,
      scale: 0,
      yOffset: 0,
      xOffset: 0,
    },
  },
};

export type ResultBoxSize = 75 | 85 | 95 | 100;
export type ResultActionPlacement = "inside" | "below";
export type ResultInsidePosition = "bottom" | "right" | "top";
export type AutoSaveFormat = "JPG" | "PNG" | "WEBP";

export interface DriveShareConfig {
  enabled: boolean;
  allowBulkZip: boolean;
  showOriginalCaptures: boolean;
  hideGuestLeads: boolean;
}

export const DEFAULT_DRIVE_SHARE_CONFIG: DriveShareConfig = {
  enabled: true,
  allowBulkZip: true,
  showOriginalCaptures: true,
  hideGuestLeads: false,
};

export interface GuestDownloadConfig {
  headerText: string;
  subText: string;
  welcomeEnabled: boolean;
  popupMessage: string;
  popupButtonText: string;
  filePattern: string;
  bgClass: string;
  customBgUrl: string;
  customBgType: "image" | "video" | null;
  customBgName: string;
  originalPhotoEnabled: boolean;
  dlPhotoText: string;
  dlVideoText: string;
  layoutStyle: "neon" | "minimal";
  orientation: "portrait" | "landscape";

  // Result Screen & Screen Sharing additions
  resultDimmer: number;
  resultBoxSize: ResultBoxSize;
  actionPlacement: ResultActionPlacement;
  insidePosition: ResultInsidePosition;
  showRegenerateBtn: boolean;
  maxRegenerateCount: number;
  showPrintBtn: boolean;
  printOriginalPhoto: boolean;
  autoReturnAfterPrint: boolean;
  showVideoBtn: boolean;
  showOriginalBtn: boolean;
  showDownloadBtn: boolean;
  showShareBtn: boolean;
  showQrCode: boolean;
  autoSaveToPc: boolean;
  autoSaveFormat: AutoSaveFormat;
  driveShare?: DriveShareConfig;
}

export const DEFAULT_GUEST_DOWNLOAD_CONFIG: GuestDownloadConfig = {
  headerText: "YOUR DIGITAL ART",
  subText: "CEKREKS PHOTOBOOTH",
  welcomeEnabled: true,
  popupMessage: "Thank you for attending! You can now download your photos.",
  popupButtonText: "Agree & Continue",
  filePattern: "",
  bgClass: "tpl-hex",
  customBgUrl: "",
  customBgType: null,
  customBgName: "",
  originalPhotoEnabled: true,
  dlPhotoText: "DOWNLOAD PHOTO",
  dlVideoText: "DOWNLOAD VIDEO",
  layoutStyle: "neon",
  orientation: "portrait",

  resultDimmer: 60,
  resultBoxSize: 75,
  actionPlacement: "inside",
  insidePosition: "bottom",
  showRegenerateBtn: true,
  maxRegenerateCount: 0,
  showPrintBtn: true,
  printOriginalPhoto: false,
  autoReturnAfterPrint: false,
  showVideoBtn: true,
  showOriginalBtn: true,
  showDownloadBtn: false,
  showShareBtn: true,
  showQrCode: true,
  autoSaveToPc: true,
  autoSaveFormat: "JPG",
  driveShare: { ...DEFAULT_DRIVE_SHARE_CONFIG },
};

export interface UploadedEventMediaResponse {
  ok: boolean;
  error?: string;
  media?: {
    url: string;
    backgroundType: "image" | "video";
    fileName: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  };
  item?: CustomBackgroundMediaItem;
  customBackgrounds?: CustomBackgroundMediaItem[];
  overlayItem?: OutputOverlayTemplateItem;
  customOverlays?: OutputOverlayTemplateItem[];
}

export interface PresignedEventMediaResponse {
  ok: boolean;
  error?: string;
  presigned?: {
    uploadUrl: string;
    publicUrl: string;
    objectKey: string;
    fileName: string;
    backgroundType: "image" | "video";
    mimeType: string;
    expiresInSeconds: number;
  };
}

export interface DeletedEventMediaResponse {
  ok: boolean;
  error?: string;
  deletedUrl?: string;
  identityConfig?: EventIdentityConfig;
  outputConfig?: EventOutputConfig;
}

function normalizeCustomBackgrounds(raw: unknown): CustomBackgroundMediaItem[] {
  if (!Array.isArray(raw)) return [];
  const seenUrls = new Set<string>();
  const items: CustomBackgroundMediaItem[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const url = typeof item.url === "string" ? item.url.trim() : "";
    const type =
      item.type === "image" || item.type === "video" ? item.type : null;
    if (!url || !type || seenUrls.has(url)) continue;

    seenUrls.add(url);
    const id =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim()
        : url;
    const name =
      typeof item.name === "string" && item.name.trim()
        ? item.name.trim()
        : "Custom Media";
    const createdAt =
      typeof item.createdAt === "string" ? item.createdAt : undefined;

    items.push({ id, url, type, name, ...(createdAt ? { createdAt } : {}) });
  }

  return items;
}

function normalizeBool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeStr(value: unknown, fallback: string, maxLen = 200): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  let clean = value.trim();
  if (!clean.startsWith("#")) clean = `#${clean}`;
  if (/^#[0-9a-f]{3}$/i.test(clean)) {
    const [r, g, b] = clean.slice(1).split("");
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return /^#[0-9a-f]{6}$/i.test(clean) ? clean.toLowerCase() : fallback;
}

function normalizeRange(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function normalizeChoice<T extends string | number>(
  value: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function normalizeIdentityConfig(raw: unknown): EventIdentityConfig {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_EVENT_IDENTITY_CONFIG,
      customBackgrounds: [],
    };
  }

  const obj = raw as Record<string, unknown>;
  const autoReset = normalizeBool(
    obj.autoReset,
    DEFAULT_EVENT_IDENTITY_CONFIG.autoReset
  );
  const autoResetSeconds = normalizeRange(
    obj.autoResetSeconds,
    15,
    120,
    DEFAULT_EVENT_IDENTITY_CONFIG.autoResetSeconds
  );

  const backgroundType: IdentityBackgroundType =
    obj.backgroundType === "image" ||
    obj.backgroundType === "video" ||
    obj.backgroundType === "preset"
      ? obj.backgroundType
      : DEFAULT_EVENT_IDENTITY_CONFIG.backgroundType;

  const rawBackgroundValue =
    typeof obj.backgroundValue === "string" && obj.backgroundValue.trim()
      ? obj.backgroundValue.trim()
      : DEFAULT_EVENT_IDENTITY_CONFIG.backgroundValue;

  const backgroundValue =
    backgroundType === "video"
      ? resolveDefaultTemplateMediaUrl(rawBackgroundValue)
      : rawBackgroundValue;

  const backgroundName =
    typeof obj.backgroundName === "string" ? obj.backgroundName : "";

  const customBackgrounds = normalizeCustomBackgrounds(obj.customBackgrounds);

  return {
    autoReset,
    autoResetSeconds,
    backgroundType,
    backgroundValue,
    backgroundName,
    customBackgrounds,
    backgroundDimmer: normalizeRange(
      obj.backgroundDimmer,
      0,
      95,
      DEFAULT_EVENT_IDENTITY_CONFIG.backgroundDimmer
    ),

    enableEventName: normalizeBool(
      obj.enableEventName,
      DEFAULT_EVENT_IDENTITY_CONFIG.enableEventName
    ),
    enableEventDesc: normalizeBool(
      obj.enableEventDesc,
      DEFAULT_EVENT_IDENTITY_CONFIG.enableEventDesc
    ),
    enableGalleryBtn: normalizeBool(
      obj.enableGalleryBtn,
      DEFAULT_EVENT_IDENTITY_CONFIG.enableGalleryBtn
    ),
    enableSettingsBtn: normalizeBool(
      obj.enableSettingsBtn,
      DEFAULT_EVENT_IDENTITY_CONFIG.enableSettingsBtn
    ),
    enableFullscreenBtn: normalizeBool(
      obj.enableFullscreenBtn,
      DEFAULT_EVENT_IDENTITY_CONFIG.enableFullscreenBtn
    ),
    launchLayout: normalizeChoice(
      obj.launchLayout,
      ["launch-gallery", "launch-only", "custom-text", "touch-anywhere"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.launchLayout
    ),
    customStartText: normalizeStr(
      obj.customStartText,
      DEFAULT_EVENT_IDENTITY_CONFIG.customStartText,
      120
    ),
    launchLabel: normalizeStr(
      obj.launchLabel,
      DEFAULT_EVENT_IDENTITY_CONFIG.launchLabel,
      60
    ),
    galleryLabel: normalizeStr(
      obj.galleryLabel,
      DEFAULT_EVENT_IDENTITY_CONFIG.galleryLabel,
      60
    ),

    typographyEnabled: normalizeBool(
      obj.typographyEnabled,
      DEFAULT_EVENT_IDENTITY_CONFIG.typographyEnabled
    ),
    titleGlow: normalizeBool(
      obj.titleGlow,
      DEFAULT_EVENT_IDENTITY_CONFIG.titleGlow
    ),
    titleSize: normalizeChoice(
      Number(obj.titleSize),
      [22, 28, 36, 44] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.titleSize
    ),
    titleFont: normalizeChoice(
      obj.titleFont,
      ["font-display", "font-sans", "font-mono", "font-serif"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.titleFont
    ),
    titleVPos: normalizeChoice(
      obj.titleVPos,
      ["top", "center", "bottom"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.titleVPos
    ),
    titleAlign: normalizeChoice(
      obj.titleAlign,
      ["left", "center", "right"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.titleAlign
    ),
    titleColor: normalizeHexColor(
      obj.titleColor,
      DEFAULT_EVENT_IDENTITY_CONFIG.titleColor
    ),
    titleOpacity: normalizeRange(
      obj.titleOpacity,
      10,
      100,
      DEFAULT_EVENT_IDENTITY_CONFIG.titleOpacity
    ),

    descSize: normalizeChoice(
      Number(obj.descSize),
      [10, 12, 15, 18] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.descSize
    ),
    descFont: normalizeChoice(
      obj.descFont,
      ["font-sans", "font-mono", "font-display", "font-editorial"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.descFont
    ),
    descSpacing: normalizeChoice(
      obj.descSpacing,
      ["0.02em", "0.15em", "0.28em"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.descSpacing
    ),
    descAlign: normalizeChoice(
      obj.descAlign,
      ["left", "center", "right"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.descAlign
    ),
    descColor: normalizeHexColor(
      obj.descColor,
      DEFAULT_EVENT_IDENTITY_CONFIG.descColor
    ),
    descOpacity: normalizeRange(
      obj.descOpacity,
      10,
      100,
      DEFAULT_EVENT_IDENTITY_CONFIG.descOpacity
    ),

    logoEnabled: normalizeBool(
      obj.logoEnabled,
      DEFAULT_EVENT_IDENTITY_CONFIG.logoEnabled
    ),
    logoUrl:
      typeof obj.logoUrl === "string" ? obj.logoUrl.trim() : "",
    logoSize: normalizeChoice(
      Number(obj.logoSize),
      [32, 48, 64, 88, 112] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.logoSize
    ),
    logoPos: normalizeChoice(
      obj.logoPos,
      ["top", "below-title", "bottom"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.logoPos
    ),
    logoAlign: normalizeChoice(
      obj.logoAlign,
      ["left", "center", "right"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.logoAlign
    ),
    logoOpacity: normalizeRange(
      obj.logoOpacity,
      10,
      100,
      DEFAULT_EVENT_IDENTITY_CONFIG.logoOpacity
    ),

    buttonsEnabled: normalizeBool(
      obj.buttonsEnabled,
      DEFAULT_EVENT_IDENTITY_CONFIG.buttonsEnabled
    ),
    btnSize: normalizeChoice(
      obj.btnSize,
      ["sm", "md", "lg"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.btnSize
    ),
    btnWidth: normalizeChoice(
      obj.btnWidth,
      ["auto", "medium", "wide", "full"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.btnWidth
    ),
    btnShape: normalizeChoice(
      obj.btnShape,
      ["sharp", "rounded", "pill", "square"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.btnShape
    ),
    btnPos: normalizeChoice(
      obj.btnPos,
      ["below-title", "bottom"] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.btnPos
    ),
    btnGlow: normalizeBool(
      obj.btnGlow,
      DEFAULT_EVENT_IDENTITY_CONFIG.btnGlow
    ),
    primaryBg: normalizeHexColor(
      obj.primaryBg,
      DEFAULT_EVENT_IDENTITY_CONFIG.primaryBg
    ),
    primaryText: normalizeHexColor(
      obj.primaryText,
      DEFAULT_EVENT_IDENTITY_CONFIG.primaryText
    ),
    primaryOpacity: normalizeRange(
      obj.primaryOpacity,
      10,
      100,
      DEFAULT_EVENT_IDENTITY_CONFIG.primaryOpacity
    ),
    primaryBorder: normalizeChoice(
      Number(obj.primaryBorder),
      [0, 1, 2] as const,
      DEFAULT_EVENT_IDENTITY_CONFIG.primaryBorder
    ),
    secondaryBg: normalizeHexColor(
      obj.secondaryBg,
      DEFAULT_EVENT_IDENTITY_CONFIG.secondaryBg
    ),
    secondaryText: normalizeHexColor(
      obj.secondaryText,
      DEFAULT_EVENT_IDENTITY_CONFIG.secondaryText
    ),
    secondaryOpacity: normalizeRange(
      obj.secondaryOpacity,
      10,
      100,
      DEFAULT_EVENT_IDENTITY_CONFIG.secondaryOpacity
    ),
    securityPinEnabled: normalizeBool(
      obj.securityPinEnabled,
      DEFAULT_EVENT_IDENTITY_CONFIG.securityPinEnabled
    ),
    securityPin:
      typeof obj.securityPin === "string"
        ? obj.securityPin.trim().slice(0, 12)
        : DEFAULT_EVENT_IDENTITY_CONFIG.securityPin,
  };
}

export function normalizeScreenKonvensionalConfig(
  raw: unknown
): ScreenKonvensionalConfig {
  const def = DEFAULT_SCREEN_KONVENSIONAL_CONFIG;
  if (!raw || typeof raw !== "object") {
    return {
      ...def,
      cameraFilters: { ...def.cameraFilters },
      modesEnabled: { ...def.modesEnabled },
      photoSettings: { ...def.photoSettings },
      gifSettings: { ...def.gifSettings },
      boomSettings: { ...def.boomSettings },
      videoSettings: { ...def.videoSettings },
    };
  }

  const obj = raw as Record<string, unknown>;
  const rawModes =
    obj.modesEnabled && typeof obj.modesEnabled === "object"
      ? (obj.modesEnabled as Record<string, unknown>)
      : {};
  const rawPhoto =
    obj.photoSettings && typeof obj.photoSettings === "object"
      ? (obj.photoSettings as Record<string, unknown>)
      : {};
  const rawGif =
    obj.gifSettings && typeof obj.gifSettings === "object"
      ? (obj.gifSettings as Record<string, unknown>)
      : {};
  const rawBoom =
    obj.boomSettings && typeof obj.boomSettings === "object"
      ? (obj.boomSettings as Record<string, unknown>)
      : {};
  const rawVideo =
    obj.videoSettings && typeof obj.videoSettings === "object"
      ? (obj.videoSettings as Record<string, unknown>)
      : {};
  const rawFilters =
    obj.cameraFilters && typeof obj.cameraFilters === "object"
      ? (obj.cameraFilters as Record<string, unknown>)
      : {};

  const boomDurRaw = Number(rawBoom.duration);
  const boomDuration = Number.isFinite(boomDurRaw)
    ? Math.min(10, Math.max(1, Math.round(boomDurRaw * 2) / 2))
    : def.boomSettings.duration;

  return {
    activeMode: normalizeChoice(
      obj.activeMode,
      ["photo", "gif", "boomerang", "video"] as const,
      def.activeMode
    ),
    orientation: normalizeChoice(
      obj.orientation,
      ["portrait", "landscape"] as const,
      def.orientation
    ),
    aspectRatio: normalizeChoice(
      obj.aspectRatio,
      ["9:16", "3:4", "1:1", "16:9"] as const,
      def.aspectRatio
    ),
    showLive: normalizeBool(obj.showLive, def.showLive),
    cropLive: normalizeBool(obj.cropLive, def.cropLive),
    mirrorLive: normalizeBool(obj.mirrorLive, def.mirrorLive),
    rotation: normalizeChoice(
      obj.rotation,
      ["0", "90", "180", "270"] as const,
      def.rotation
    ),
    autoTrigger: normalizeBool(obj.autoTrigger, def.autoTrigger),
    flashWhite: normalizeBool(obj.flashWhite, def.flashWhite),
    cancelBtn: normalizeBool(obj.cancelBtn, def.cancelBtn),
    useStartButton: normalizeBool(obj.useStartButton, def.useStartButton),
    syncTemplate: normalizeBool(obj.syncTemplate, def.syncTemplate),
    countdownColor: normalizeHexColor(obj.countdownColor, def.countdownColor),
    thumbnails: normalizeBool(obj.thumbnails, def.thumbnails),
    thumbPos: normalizeChoice(
      obj.thumbPos,
      ["bottom", "right", "top"] as const,
      def.thumbPos
    ),
    headerText:
      typeof obj.headerText === "string"
        ? obj.headerText.slice(0, 100)
        : def.headerText,
    showPngGuide: normalizeBool(obj.showPngGuide, def.showPngGuide),
    reviewBeforeProcess: normalizeBool(
      obj.reviewBeforeProcess,
      def.reviewBeforeProcess
    ),
    whiteScreenFlash: normalizeBool(
      obj.whiteScreenFlash,
      def.whiteScreenFlash
    ),
    cameraSourceId: normalizeStr(obj.cameraSourceId, def.cameraSourceId, 200),
    cameraFilters: {
      exposure: normalizeRange(
        rawFilters.exposure,
        50,
        150,
        def.cameraFilters.exposure
      ),
      contrast: normalizeRange(
        rawFilters.contrast,
        50,
        150,
        def.cameraFilters.contrast
      ),
      highlights: normalizeRange(
        rawFilters.highlights,
        50,
        150,
        def.cameraFilters.highlights
      ),
      shadows: normalizeRange(
        rawFilters.shadows,
        50,
        150,
        def.cameraFilters.shadows
      ),
      saturation: normalizeRange(
        rawFilters.saturation,
        0,
        200,
        def.cameraFilters.saturation
      ),
      temp: normalizeRange(rawFilters.temp, -50, 50, def.cameraFilters.temp),
      hue: normalizeRange(rawFilters.hue, -180, 180, def.cameraFilters.hue),
      sharpen: normalizeRange(
        rawFilters.sharpen,
        0,
        100,
        def.cameraFilters.sharpen
      ),
    },
    modesEnabled: {
      photo: normalizeBool(rawModes.photo, def.modesEnabled.photo),
      gif: normalizeBool(rawModes.gif, def.modesEnabled.gif),
      boomerang: normalizeBool(rawModes.boomerang, def.modesEnabled.boomerang),
      video: normalizeBool(rawModes.video, def.modesEnabled.video),
    },
    photoSettings: {
      before1: normalizeRange(rawPhoto.before1, 1, 15, def.photoSettings.before1),
      beforeOther: normalizeRange(
        rawPhoto.beforeOther,
        1,
        15,
        def.photoSettings.beforeOther
      ),
      preview: normalizeRange(rawPhoto.preview, 1, 10, def.photoSettings.preview),
      alsoGif: normalizeBool(rawPhoto.alsoGif, def.photoSettings.alsoGif),
    },
    gifSettings: {
      size: normalizeStr(rawGif.size, def.gifSettings.size, 60),
      before1: normalizeRange(rawGif.before1, 1, 15, def.gifSettings.before1),
      beforeOther: normalizeRange(
        rawGif.beforeOther,
        1,
        15,
        def.gifSettings.beforeOther
      ),
      preview: normalizeRange(rawGif.preview, 1, 10, def.gifSettings.preview),
      delay: normalizeRange(rawGif.delay, 100, 2000, def.gifSettings.delay),
      reverse: normalizeBool(rawGif.reverse, def.gifSettings.reverse),
      photosToCapture: normalizeRange(
        rawGif.photosToCapture,
        2,
        10,
        def.gifSettings.photosToCapture
      ),
    },
    boomSettings: {
      size: normalizeStr(rawBoom.size, def.boomSettings.size, 60),
      countdown: normalizeRange(
        rawBoom.countdown,
        1,
        15,
        def.boomSettings.countdown
      ),
      delay: normalizeRange(rawBoom.delay, 10, 120, def.boomSettings.delay),
      duration: boomDuration,
    },
    videoSettings: {
      orientation: normalizeStr(
        rawVideo.orientation,
        def.videoSettings.orientation,
        40
      ),
      size: normalizeStr(rawVideo.size, def.videoSettings.size, 40),
      quality: normalizeRange(rawVideo.quality, 10, 100, def.videoSettings.quality),
      type: normalizeChoice(
        rawVideo.type,
        ["video", "360"] as const,
        def.videoSettings.type
      ),
      clips: normalizeRange(rawVideo.clips, 1, 5, def.videoSettings.clips),
      countdown1: normalizeRange(
        rawVideo.countdown1,
        1,
        15,
        def.videoSettings.countdown1
      ),
      countdownOther: normalizeRange(
        rawVideo.countdownOther,
        1,
        15,
        def.videoSettings.countdownOther
      ),
      recordOnMotion: normalizeBool(
        rawVideo.recordOnMotion,
        def.videoSettings.recordOnMotion
      ),
      duration: normalizeRange(
        rawVideo.duration,
        3,
        60,
        def.videoSettings.duration
      ),
    },
  };
}

export function normalizeDriveShareConfig(raw: unknown): DriveShareConfig {
  const def = DEFAULT_DRIVE_SHARE_CONFIG;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...def };
  }
  const obj = raw as Record<string, unknown>;
  return {
    enabled: normalizeBool(obj.enabled, def.enabled),
    allowBulkZip: normalizeBool(obj.allowBulkZip, def.allowBulkZip),
    showOriginalCaptures: normalizeBool(
      obj.showOriginalCaptures,
      def.showOriginalCaptures
    ),
    hideGuestLeads: normalizeBool(obj.hideGuestLeads, def.hideGuestLeads),
  };
}

export function normalizeGuestDownloadConfig(
  raw: unknown
): GuestDownloadConfig {
  const def = DEFAULT_GUEST_DOWNLOAD_CONFIG;
  if (!raw || typeof raw !== "object") {
    return { ...def, driveShare: { ...DEFAULT_DRIVE_SHARE_CONFIG } };
  }

  const obj = raw as Record<string, unknown>;
  const rawBgClass =
    typeof obj.bgClass === "string" && /^(tpl-[a-z0-9-]+|bg-black)$/i.test(obj.bgClass.trim())
      ? obj.bgClass.trim()
      : def.bgClass;

  const customBgUrl =
    typeof obj.customBgUrl === "string" ? obj.customBgUrl.trim().slice(0, 500) : "";
  const customBgType =
    customBgUrl && (obj.customBgType === "image" || obj.customBgType === "video")
      ? obj.customBgType
      : null;

  return {
    headerText:
      typeof obj.headerText === "string"
        ? obj.headerText.trim().slice(0, 100)
        : def.headerText,
    subText:
      typeof obj.subText === "string"
        ? obj.subText.trim().slice(0, 120)
        : def.subText,
    welcomeEnabled: normalizeBool(obj.welcomeEnabled, def.welcomeEnabled),
    popupMessage:
      typeof obj.popupMessage === "string"
        ? obj.popupMessage.trim().slice(0, 300)
        : def.popupMessage,
    popupButtonText:
      typeof obj.popupButtonText === "string"
        ? obj.popupButtonText.trim().slice(0, 60)
        : def.popupButtonText,
    filePattern:
      typeof obj.filePattern === "string"
        ? obj.filePattern.trim().slice(0, 120)
        : def.filePattern,
    bgClass: rawBgClass,
    customBgUrl,
    customBgType,
    customBgName:
      typeof obj.customBgName === "string"
        ? obj.customBgName.trim().slice(0, 120)
        : "",
    originalPhotoEnabled: normalizeBool(
      obj.originalPhotoEnabled,
      def.originalPhotoEnabled
    ),
    dlPhotoText: normalizeStr(obj.dlPhotoText, def.dlPhotoText, 60),
    dlVideoText: normalizeStr(obj.dlVideoText, def.dlVideoText, 60),
    layoutStyle: normalizeChoice(
      obj.layoutStyle,
      ["neon", "minimal"] as const,
      def.layoutStyle
    ),
    orientation: normalizeChoice(
      obj.orientation,
      ["portrait", "landscape"] as const,
      def.orientation
    ),

    resultDimmer: normalizeRange(obj.resultDimmer, 0, 100, def.resultDimmer),
    resultBoxSize: normalizeChoice(
      Number(obj.resultBoxSize),
      [75, 85, 95, 100] as const,
      def.resultBoxSize
    ),
    actionPlacement: normalizeChoice(
      obj.actionPlacement,
      ["inside", "below"] as const,
      def.actionPlacement
    ),
    insidePosition: normalizeChoice(
      obj.insidePosition,
      ["bottom", "right", "top"] as const,
      def.insidePosition
    ),
    showRegenerateBtn: normalizeBool(
      obj.showRegenerateBtn,
      def.showRegenerateBtn
    ),
    maxRegenerateCount: normalizeRange(
      obj.maxRegenerateCount,
      0,
      99,
      def.maxRegenerateCount
    ),
    showPrintBtn: normalizeBool(obj.showPrintBtn, def.showPrintBtn),
    printOriginalPhoto: normalizeBool(
      obj.printOriginalPhoto,
      def.printOriginalPhoto
    ),
    autoReturnAfterPrint: normalizeBool(
      obj.autoReturnAfterPrint,
      def.autoReturnAfterPrint
    ),
    showVideoBtn: normalizeBool(obj.showVideoBtn, def.showVideoBtn),
    showOriginalBtn: normalizeBool(obj.showOriginalBtn, def.showOriginalBtn),
    showDownloadBtn: normalizeBool(obj.showDownloadBtn, def.showDownloadBtn),
    showShareBtn: normalizeBool(obj.showShareBtn, def.showShareBtn),
    showQrCode: normalizeBool(obj.showQrCode, def.showQrCode),
    autoSaveToPc: normalizeBool(obj.autoSaveToPc, def.autoSaveToPc),
    autoSaveFormat: normalizeChoice(
      obj.autoSaveFormat,
      ["JPG", "PNG", "WEBP"] as const,
      def.autoSaveFormat
    ),
    driveShare: normalizeDriveShareConfig(obj.driveShare),
  };
}

function normalizeDecimalRange(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(max, Math.max(min, num)) * 100) / 100;
}

function normalizePrinterDeviceConfig(
  raw: unknown,
  def: PrinterDeviceConfig
): PrinterDeviceConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...def };
  }
  const obj = raw as Record<string, unknown>;
  return {
    name: normalizeStr(obj.name, def.name, 140),
    paper: normalizeStr(obj.paper, def.paper, 60),
    finish: normalizeStr(obj.finish, def.finish, 40),
    orientation: normalizeChoice(
      obj.orientation,
      ["AUTO", "PORTRAIT", "LANDSCAPE"] as const,
      def.orientation
    ),
    fineTuningEnabled: normalizeBool(
      obj.fineTuningEnabled,
      def.fineTuningEnabled
    ),
    brightness: normalizeRange(obj.brightness, -50, 50, def.brightness),
    fade: normalizeRange(obj.fade, 0, 50, def.fade),
    scale: normalizeDecimalRange(obj.scale, -25, 25, def.scale),
    yOffset: normalizeDecimalRange(obj.yOffset, -50, 50, def.yOffset),
    xOffset: normalizeDecimalRange(obj.xOffset, -50, 50, def.xOffset),
  };
}

export function normalizePrintSettingsConfig(
  raw: unknown
): PrintSettingsConfig {
  const def = DEFAULT_PRINT_SETTINGS_CONFIG;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      ...def,
      printers: {
        main: { ...def.printers.main },
        secondary: { ...def.printers.secondary },
      },
    };
  }
  const obj = raw as Record<string, unknown>;
  const rawPrinters =
    obj.printers && typeof obj.printers === "object" && !Array.isArray(obj.printers)
      ? (obj.printers as Record<string, unknown>)
      : {};

  return {
    enablePrinting: normalizeBool(obj.enablePrinting, def.enablePrinting),
    printAuto: normalizeBool(obj.printAuto, def.printAuto),
    showButton: normalizeBool(obj.showButton, def.showButton),
    bothPrinters: normalizeBool(obj.bothPrinters, def.bothPrinters),
    autorotate: normalizeBool(obj.autorotate, def.autorotate),
    limitPrints: normalizeBool(obj.limitPrints, def.limitPrints),
    perEvent: normalizeRange(obj.perEvent, 0, 100000, def.perEvent),
    perSession: normalizeRange(obj.perSession, 1, 50, def.perSession),
    maxCopies: normalizeRange(obj.maxCopies, 1, 50, def.maxCopies),
    sharpening: normalizeChoice(
      obj.sharpening,
      ["None", "Low", "Medium", "High"] as const,
      def.sharpening
    ),
    printers: {
      main: normalizePrinterDeviceConfig(rawPrinters.main, def.printers.main),
      secondary: normalizePrinterDeviceConfig(
        rawPrinters.secondary,
        def.printers.secondary
      ),
    },
  };
}
