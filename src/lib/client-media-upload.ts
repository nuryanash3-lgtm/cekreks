import type { EventGalleryApiResponse } from "@/lib/booth-composite";
import type {
  PresignedEventMediaResponse,
  UploadedEventMediaResponse,
} from "@/lib/event-settings-types";

export type MediaUploadUsage =
  | "background"
  | "logo"
  | "overlay"
  | "concept"
  | "concept-bg"
  | "guest-bg";

export interface UploadEventMediaOptions {
  eventCode: string;
  file: File | Blob;
  fileName: string;
  mimeType: string;
  kind: "image" | "video";
  usage: MediaUploadUsage;
  dimensions?: string;
  source?: "upload" | "editor";
}

export interface UploadEventImageOptions {
  eventCode: string;
  file: File | Blob;
  fileName: string;
  mimeType: string;
  usage: "background" | "logo" | "overlay" | "concept";
  dimensions?: string;
  source?: "upload" | "editor";
}

async function uploadMediaToEndpoint(options: {
  endpoint: string;
  file: File | Blob;
  fileName: string;
  mimeType: string;
  kind: "image" | "video";
  usage: MediaUploadUsage;
  dimensions?: string;
  source?: "upload" | "editor";
}): Promise<UploadedEventMediaResponse> {
  const {
    endpoint,
    file,
    fileName,
    mimeType,
    kind,
    usage,
    dimensions = "",
    source = "upload",
  } = options;

  const normalizedMime =
    mimeType.trim().toLowerCase() || (kind === "video" ? "video/mp4" : "image/png");

  // 1. Try presigned direct browser-to-R2 upload first
  try {
    const presignRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "presign",
        kind,
        usage,
        mimeType: normalizedMime,
        sizeBytes: file.size,
      }),
    });

    const presignData = (await presignRes.json().catch(() => null)) as
      | PresignedEventMediaResponse
      | null;

    if (presignRes.ok && presignData?.ok && presignData.presigned) {
      const r2Res = await fetch(presignData.presigned.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": presignData.presigned.mimeType },
        body: file,
      });

      if (r2Res.ok) {
        const confirmRes = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "confirm",
            objectKey: presignData.presigned.objectKey,
            originalName: fileName,
            kind,
            usage,
            dimensions,
            source,
          }),
        });

        const confirmData = (await confirmRes.json().catch(() => null)) as
          | UploadedEventMediaResponse
          | null;
        if (confirmRes.ok && confirmData?.ok && confirmData.media?.url) {
          return confirmData;
        }
      }
    }
  } catch {
    // Fall back to multipart server upload below (e.g., if R2 PUT CORS is not set)
  }

  // 2. Fallback: multipart/form-data upload via Next.js route -> R2
  const formData = new FormData();
  const uploadFile =
    file instanceof File
      ? file
      : new File([file], fileName, { type: normalizedMime });
  formData.append("file", uploadFile);
  formData.append("kind", kind);
  formData.append("usage", usage);
  if (dimensions) formData.append("dimensions", dimensions);
  if (source) formData.append("source", source);

  const fallbackRes = await fetch(endpoint, {
    method: "POST",
    body: formData,
  });

  const fallbackData = (await fallbackRes.json().catch(() => null)) as
    | UploadedEventMediaResponse
    | null;

  if (!fallbackRes.ok || !fallbackData?.ok || !fallbackData.media?.url) {
    throw new Error(
      fallbackData?.error ||
        `Gagal mengunggah ${kind === "video" ? "video" : "gambar"} ke Cloudflare R2.`
    );
  }

  return fallbackData;
}

/**
 * Uploads an event image or video to Cloudflare R2 using presigned PUT when allowed by CORS,
 * automatically falling back to multipart upload through the API route.
 */
export async function uploadEventMediaToR2(
  options: UploadEventMediaOptions
): Promise<UploadedEventMediaResponse> {
  return uploadMediaToEndpoint({
    endpoint: `/api/events/${encodeURIComponent(options.eventCode)}/upload-media`,
    file: options.file,
    fileName: options.fileName,
    mimeType: options.mimeType,
    kind: options.kind,
    usage: options.usage,
    dimensions: options.dimensions,
    source: options.source,
  });
}

/**
 * Uploads an admin master concept image to Cloudflare R2 using presigned PUT
 * with automatic fallback to multipart upload.
 */
export async function uploadAdminConceptImageToR2(options: {
  file: File | Blob;
  fileName: string;
  mimeType: string;
}): Promise<UploadedEventMediaResponse> {
  return uploadMediaToEndpoint({
    endpoint: "/api/admin/concepts/upload",
    file: options.file,
    fileName: options.fileName,
    mimeType: options.mimeType,
    kind: "image",
    usage: "concept",
  });
}

/**
 * Uploads an event image to Cloudflare R2 using presigned PUT when allowed by CORS,
 * automatically falling back to multipart upload through the API route.
 */
export async function uploadEventImageToR2(
  options: UploadEventImageOptions
): Promise<UploadedEventMediaResponse> {
  return uploadEventMediaToR2({
    ...options,
    kind: "image",
  });
}

function normalizeBoothImageMime(
  mimeType: string
): "image/jpeg" | "image/png" | "image/webp" {
  const normalized = mimeType.trim().toLowerCase();
  if (normalized === "image/png") return "image/png";
  if (normalized === "image/webp") return "image/webp";
  return "image/jpeg";
}

async function resolveUploadableImageBlob(
  sourceUrl: string
): Promise<Blob | null> {
  const trimmed = sourceUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("data:")) {
    if (!trimmed.includes(";base64,")) return null;
    const blob = dataUrlToBlob(trimmed);
    const mimeType = normalizeBoothImageMime(blob.type);
    return blob.type === mimeType
      ? blob
      : new Blob([blob], { type: mimeType });
  }
  if (trimmed.startsWith("blob:")) {
    const res = await fetch(trimmed);
    if (!res.ok) {
      throw new Error("Gagal membaca data foto dari memori browser.");
    }
    const blob = await res.blob();
    const mimeType = normalizeBoothImageMime(blob.type);
    return blob.type === mimeType
      ? blob
      : new Blob([blob], { type: mimeType });
  }
  return null;
}

async function putBlobToPresignedR2(
  uploadUrl: string,
  mimeType: string,
  blob: Blob
): Promise<void> {
  const res = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": mimeType },
    body: blob,
  });
  if (!res.ok) {
    throw new Error(
      `Gagal mengunggah foto ke Cloudflare R2 (HTTP ${res.status}).`
    );
  }
}

export interface SaveGalleryResultPayload {
  eventCode: string;
  resultImageUrl: string;
  originalImageUrl?: string | null;
  sessionId?: string | null;
  conceptId?: string | null;
  conceptTitle: string;
  aiModelUsed?: string;
  renderDurationMs?: number;
}

/**
 * Saves a finished booth result (and optional primary original photo) to R2 via
 * presigned PUT URLs so large DSLR files bypass serverless JSON body limits,
 * then records the session & media metadata in PostgreSQL.
 */
export async function saveGalleryResultViaPresignedR2(
  params: SaveGalleryResultPayload
): Promise<EventGalleryApiResponse> {
  const {
    eventCode,
    resultImageUrl,
    originalImageUrl = null,
    sessionId = null,
    conceptId = null,
    conceptTitle,
    aiModelUsed = conceptTitle,
    renderDurationMs,
  } = params;

  const endpoint = `/api/events/${encodeURIComponent(eventCode)}/gallery`;

  const resultBlob = await resolveUploadableImageBlob(resultImageUrl);
  let originalBlob: Blob | null = null;
  if (!sessionId && originalImageUrl) {
    try {
      originalBlob = await resolveUploadableImageBlob(originalImageUrl);
    } catch {
      originalBlob = null;
    }
  }

  let resultObjectKey: string | null = null;
  let originalObjectKey: string | null = null;

  if (resultBlob) {
    const resultMime = normalizeBoothImageMime(resultBlob.type);
    const origMime = originalBlob
      ? normalizeBoothImageMime(originalBlob.type)
      : null;

    const presignRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "presign",
        result: {
          mimeType: resultMime,
          sizeBytes: resultBlob.size,
        },
        ...(originalBlob && origMime
          ? {
              original: {
                mimeType: origMime,
                sizeBytes: originalBlob.size,
              },
            }
          : {}),
      }),
    });

    const presignData = (await presignRes.json().catch(() => null)) as
      | EventGalleryApiResponse
      | null;

    if (!presignRes.ok || !presignData?.ok || !presignData.presigned?.result) {
      throw new Error(
        presignData?.error ||
          `Gagal menyiapkan upload ke Cloudflare R2 (HTTP ${presignRes.status}).`
      );
    }

    const resultTarget = presignData.presigned.result;
    const origTarget = presignData.presigned.original;

    const uploadTasks: Promise<void>[] = [
      putBlobToPresignedR2(
        resultTarget.uploadUrl,
        resultTarget.mimeType,
        resultBlob
      ).then(() => {
        resultObjectKey = resultTarget.objectKey;
      }),
    ];

    if (origTarget && originalBlob) {
      uploadTasks.push(
        putBlobToPresignedR2(
          origTarget.uploadUrl,
          origTarget.mimeType,
          originalBlob
        )
          .then(() => {
            originalObjectKey = origTarget.objectKey;
          })
          .catch((origErr) => {
            console.warn(
              "Gagal upload foto original ke R2, lanjut simpan hasil utama:",
              origErr
            );
          })
      );
    }

    await Promise.all(uploadTasks);
  }

  const saveRes = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...(sessionId ? { sessionId } : {}),
      ...(conceptId ? { conceptId } : {}),
      conceptTitle,
      aiModelUsed,
      ...(typeof renderDurationMs === "number" ? { renderDurationMs } : {}),
      ...(resultObjectKey
        ? { resultObjectKey }
        : { resultImage: resultImageUrl }),
      ...(!sessionId && originalObjectKey
        ? { originalObjectKey }
        : !sessionId && originalImageUrl && !originalBlob
          ? { originalImage: originalImageUrl }
          : {}),
    }),
  });

  const saveData = (await saveRes.json().catch(() => null)) as
    | EventGalleryApiResponse
    | null;

  if (!saveRes.ok || !saveData?.ok || !saveData.item) {
    throw new Error(
      saveData?.error ||
        `Gagal menyimpan hasil foto ke galeri (HTTP ${saveRes.status}).`
    );
  }

  return saveData;
}

/**
 * Converts a canvas or data URL into a PNG Blob.
 */
export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(",");
  const mimeMatch = header?.match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : "image/png";
  const binary = atob(base64 || "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}
