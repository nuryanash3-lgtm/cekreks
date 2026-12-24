import JSZip from "jszip";
import { saveAs } from "file-saver";
import type { DriveShareConfig } from "@/lib/event-settings-types";

export type DataMediaCategory = "photo" | "original" | "video";

export interface DataMediaFileItem {
  id: string;
  sessionId: string | null;
  sessionCode: string;
  name: string;
  type: DataMediaCategory;
  rawMediaType: string;
  concept: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  sizeLabel: string;
  createdAt: string;
  guestName: string;
  guestContact: string;
  guestEmail: string;
}

export interface DataSessionLeadItem {
  id: string;
  sessionCode: string;
  concept: string;
  guestName: string;
  guestContact: string;
  guestEmail: string;
  status: string;
  createdAt: string;
  mediaCount: number;
  previewMediaId: string | null;
  previewUrl: string | null;
}

export interface EventDataStats {
  totalFiles: number;
  photoCount: number;
  originalCount: number;
  videoCount: number;
  totalSessions: number;
  totalBytes: number;
}

export interface EventDataApiResponse {
  ok: boolean;
  error?: string;
  event?: {
    id: string;
    code: string;
    title: string;
    isPublic: boolean;
    shareToken: string;
  };
  files?: DataMediaFileItem[];
  sessions?: DataSessionLeadItem[];
  concepts?: string[];
  driveShare?: DriveShareConfig;
  stats?: EventDataStats;
}

export interface DriveShareApiResponse {
  ok: boolean;
  error?: string;
  event?: {
    code: string;
    title: string;
    description: string | null;
  };
  driveShare?: DriveShareConfig;
  files?: DataMediaFileItem[];
  sessions?: DataSessionLeadItem[];
  concepts?: string[];
  stats?: EventDataStats;
}

export interface RawSessionInput {
  id: string;
  sessionCode: string;
  guestName: string | null;
  guestContact: string | null;
  guestEmail: string | null;
  aiModelUsed: string | null;
  status: string;
  createdAt: Date | string;
}

export interface RawMediaInput {
  id: string;
  sessionId: string | null;
  fileName: string;
  mediaType: string;
  conceptTitle: string | null;
  fileUrl: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date | string;
}

/**
 * Normalizes raw booth_sessions, booth_media, and concept titles into unified
 * DataMediaFileItem[], DataSessionLeadItem[], sorted concept list, and stats.
 */
export function buildEventDataSummary(params: {
  sessions: RawSessionInput[];
  mediaRows: RawMediaInput[];
  conceptTitles?: string[];
  includeOriginalCaptures?: boolean;
  hideGuestLeads?: boolean;
}): {
  files: DataMediaFileItem[];
  sessions: DataSessionLeadItem[];
  concepts: string[];
  stats: EventDataStats;
} {
  const {
    sessions: rawSessions,
    mediaRows,
    conceptTitles = [],
    includeOriginalCaptures = true,
    hideGuestLeads = false,
  } = params;

  const sessionMap = new Map<string, RawSessionInput>();
  for (const s of rawSessions) {
    sessionMap.set(s.id, s);
  }

  const mediaBySession = new Map<string, RawMediaInput[]>();
  for (const m of mediaRows) {
    if (m.sessionId) {
      const list = mediaBySession.get(m.sessionId) ?? [];
      list.push(m);
      mediaBySession.set(m.sessionId, list);
    }
  }

  const conceptSet = new Set<string>();
  for (const title of conceptTitles) {
    const clean = title.trim();
    if (clean) conceptSet.add(clean);
  }

  const files: DataMediaFileItem[] = [];
  let photoCount = 0;
  let originalCount = 0;
  let videoCount = 0;
  let totalBytes = 0;

  for (const media of mediaRows) {
    const category = normalizeMediaCategory(media.mediaType);
    if (!includeOriginalCaptures && category === "original") {
      continue;
    }

    const session = media.sessionId ? sessionMap.get(media.sessionId) : undefined;
    const concept = (
      media.conceptTitle ||
      session?.aiModelUsed ||
      "BOOTH PHOTO"
    ).trim();
    if (concept) conceptSet.add(concept);

    const createdAtIso =
      media.createdAt instanceof Date
        ? media.createdAt.toISOString()
        : new Date(media.createdAt).toISOString();

    const sizeBytes = Number.isFinite(media.sizeBytes) ? Math.max(0, media.sizeBytes) : 0;
    totalBytes += sizeBytes;
    if (category === "original") originalCount += 1;
    else if (category === "video") videoCount += 1;
    else photoCount += 1;

    files.push({
      id: media.id,
      sessionId: media.sessionId,
      sessionCode: session?.sessionCode ?? media.id.slice(0, 8).toUpperCase(),
      name: media.fileName,
      type: category,
      rawMediaType: media.mediaType,
      concept,
      url: media.fileUrl,
      mimeType: media.mimeType,
      sizeBytes,
      sizeLabel: formatStorageBytes(sizeBytes),
      createdAt: createdAtIso,
      guestName: hideGuestLeads ? "" : session?.guestName?.trim() || "",
      guestContact: hideGuestLeads ? "" : session?.guestContact?.trim() || "",
      guestEmail: hideGuestLeads ? "" : session?.guestEmail?.trim() || "",
    });
  }

  const sessions: DataSessionLeadItem[] = hideGuestLeads
    ? []
    : rawSessions.map((s) => {
        const sMedia = (mediaBySession.get(s.id) ?? []).filter(
          (m) => includeOriginalCaptures || normalizeMediaCategory(m.mediaType) !== "original"
        );
        const primary =
          sMedia.find((m) => normalizeMediaCategory(m.mediaType) === "photo") ??
          sMedia[0] ??
          null;
        const concept = (
          primary?.conceptTitle ||
          s.aiModelUsed ||
          "BOOTH PHOTO"
        ).trim();
        if (concept) conceptSet.add(concept);

        const createdAtIso =
          s.createdAt instanceof Date
            ? s.createdAt.toISOString()
            : new Date(s.createdAt).toISOString();

        return {
          id: s.id,
          sessionCode: s.sessionCode,
          concept,
          guestName: s.guestName?.trim() || "",
          guestContact: s.guestContact?.trim() || "",
          guestEmail: s.guestEmail?.trim() || "",
          status: s.status,
          createdAt: createdAtIso,
          mediaCount: sMedia.length,
          previewMediaId: primary?.id ?? null,
          previewUrl: primary?.fileUrl ?? null,
        };
      });

  return {
    files,
    sessions,
    concepts: Array.from(conceptSet).sort((a, b) => a.localeCompare(b)),
    stats: {
      totalFiles: files.length,
      photoCount,
      originalCount,
      videoCount,
      totalSessions: hideGuestLeads ? 0 : rawSessions.length,
      totalBytes,
    },
  };
}

export function normalizeMediaCategory(rawType: string): DataMediaCategory {
  const lower = rawType.trim().toLowerCase();
  if (lower === "original") return "original";
  if (lower === "video" || lower === "gif" || lower === "boomerang") {
    return "video";
  }
  return "photo";
}

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDisplayDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDisplayTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function buildGuestLeadsCsv(
  sessions: DataSessionLeadItem[],
  files: DataMediaFileItem[]
): string {
  const header = [
    "Session Code",
    "Guest Name",
    "WhatsApp / Phone",
    "Email",
    "Selected Concept",
    "Status",
    "Files Count",
    "Created At",
  ]
    .map(escapeCsvCell)
    .join(",");

  if (sessions.length > 0) {
    const rows = sessions.map((s) =>
      [
        s.sessionCode,
        s.guestName || "-",
        s.guestContact || "-",
        s.guestEmail || "-",
        s.concept,
        s.status,
        String(s.mediaCount),
        new Date(s.createdAt).toISOString(),
      ]
        .map(escapeCsvCell)
        .join(",")
    );
    return [header, ...rows].join("\n");
  }

  const fallbackRows = files.map((f) =>
    [
      f.sessionCode,
      f.guestName || "-",
      f.guestContact || "-",
      f.guestEmail || "-",
      f.concept,
      "completed",
      "1",
      new Date(f.createdAt).toISOString(),
    ]
      .map(escapeCsvCell)
      .join(",")
  );
  return [header, ...fallbackRows].join("\n");
}

/**
 * Fetches a media file as a Blob, using a same-origin proxy endpoint as fallback
 * if direct browser fetch fails due to CORS.
 */
export async function fetchMediaFileBlob(params: {
  url: string;
  proxyUrl?: string;
}): Promise<Blob> {
  const { url, proxyUrl } = params;
  if (!url) {
    throw new Error("URL file kosong.");
  }

  if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("/")) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.blob();
  }

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.blob();
  } catch (directErr) {
    if (!proxyUrl) throw directErr;
    const proxyRes = await fetch(proxyUrl);
    if (!proxyRes.ok) {
      throw new Error(`Proxy HTTP ${proxyRes.status}`);
    }
    return await proxyRes.blob();
  }
}

export async function downloadSingleMediaFile(params: {
  file: DataMediaFileItem;
  proxyUrl?: string;
}): Promise<void> {
  const { file, proxyUrl } = params;
  const blob = await fetchMediaFileBlob({ url: file.url, proxyUrl });
  saveAs(blob, file.name);
}

export async function downloadEventFilesAsZip(params: {
  eventCode: string;
  files: DataMediaFileItem[];
  sessions: DataSessionLeadItem[];
  includeLeadsCsv?: boolean;
  getProxyUrl?: (file: DataMediaFileItem) => string | undefined;
}): Promise<{ downloadedCount: number; failedCount: number }> {
  const {
    eventCode,
    files,
    sessions,
    includeLeadsCsv = true,
    getProxyUrl,
  } = params;

  const safeCode = (eventCode || "EVENT").replace(/[^a-zA-Z0-9_-]/g, "_");
  const zip = new JSZip();
  const photoFolder = zip.folder(`${safeCode}_Photos`);
  const origFolder = zip.folder(`${safeCode}_Original_Captures`);
  const videoFolder = zip.folder(`${safeCode}_Videos`);

  if (includeLeadsCsv) {
    const csvContent = buildGuestLeadsCsv(sessions, files);
    zip.file(`${safeCode}_Guest_Leads_Report.csv`, csvContent);
  }

  let downloadedCount = 0;
  let failedCount = 0;
  const usedNames = new Map<string, number>();

  const uniqueName = (folderKey: string, rawName: string): string => {
    const key = `${folderKey}:${rawName}`;
    const count = usedNames.get(key) ?? 0;
    usedNames.set(key, count + 1);
    if (count === 0) return rawName;
    const dot = rawName.lastIndexOf(".");
    if (dot > 0) {
      return `${rawName.slice(0, dot)}_${count}${rawName.slice(dot)}`;
    }
    return `${rawName}_${count}`;
  };

  await Promise.all(
    files.map(async (file) => {
      try {
        const blob = await fetchMediaFileBlob({
          url: file.url,
          proxyUrl: getProxyUrl?.(file),
        });
        if (file.type === "original") {
          origFolder?.file(uniqueName("orig", file.name), blob);
        } else if (file.type === "video") {
          videoFolder?.file(uniqueName("vid", file.name), blob);
        } else {
          photoFolder?.file(uniqueName("photo", file.name), blob);
        }
        downloadedCount += 1;
      } catch (err) {
        console.warn(`Failed to include file in ZIP (${file.name}):`, err);
        failedCount += 1;
      }
    })
  );

  const dateTag = new Date().toISOString().slice(0, 10);
  const content = await zip.generateAsync({ type: "blob" });
  saveAs(content, `${safeCode}_Event_Files_${dateTag}.zip`);

  return { downloadedCount, failedCount };
}
