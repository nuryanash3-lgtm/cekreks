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

export interface EventIdentityConfig {
  autoReset: boolean;
  autoResetSeconds: number;
  backgroundType: IdentityBackgroundType;
  backgroundValue: string;
  backgroundName: string;
  customBackgrounds: CustomBackgroundMediaItem[];
}

export const DEFAULT_EVENT_IDENTITY_CONFIG: EventIdentityConfig = {
  autoReset: true,
  autoResetSeconds: 60,
  backgroundType: "video",
  backgroundValue: buildDefaultVideoTemplateUrl("video1.mp4"),
  backgroundName: "Video 1",
  customBackgrounds: [],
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

export interface EventOutputConfig {
  aspectRatio: OutputAspectRatioValue;
  ratioLabel: string;
  outputWidth: number;
  outputHeight: number;
}

export const DEFAULT_EVENT_OUTPUT_CONFIG: EventOutputConfig = {
  aspectRatio: "2:3",
  ratioLabel: "PHOTO PORTRAIT (4R)",
  outputWidth: 1205,
  outputHeight: 1795,
};

export function getOutputRatioPreset(
  ratio: string
): OutputAspectRatioPreset | undefined {
  return OUTPUT_ASPECT_RATIOS.find((item) => item.ratio === ratio);
}

export function normalizeOutputConfig(raw: unknown): EventOutputConfig {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_EVENT_OUTPUT_CONFIG };
  }

  const obj = raw as Record<string, unknown>;
  const rawRatio =
    typeof obj.aspectRatio === "string" ? obj.aspectRatio.trim() : "";
  const preset = getOutputRatioPreset(rawRatio);

  if (!preset) {
    return { ...DEFAULT_EVENT_OUTPUT_CONFIG };
  }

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

  return {
    aspectRatio: preset.ratio,
    ratioLabel: preset.label,
    outputWidth,
    outputHeight,
  };
}

export interface EventSettingsApiResponse {
  ok: boolean;
  error?: string;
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
  };
}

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

export function normalizeIdentityConfig(raw: unknown): EventIdentityConfig {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_EVENT_IDENTITY_CONFIG,
      customBackgrounds: [],
    };
  }

  const obj = raw as Record<string, unknown>;
  const autoReset =
    typeof obj.autoReset === "boolean"
      ? obj.autoReset
      : DEFAULT_EVENT_IDENTITY_CONFIG.autoReset;

  const rawSeconds = Number(obj.autoResetSeconds);
  const autoResetSeconds =
    Number.isFinite(rawSeconds) && rawSeconds >= 15 && rawSeconds <= 120
      ? Math.round(rawSeconds)
      : DEFAULT_EVENT_IDENTITY_CONFIG.autoResetSeconds;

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
  };
}
