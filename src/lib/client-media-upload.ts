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

/**
 * Uploads an event image or video to Cloudflare R2 using presigned PUT when allowed by CORS,
 * automatically falling back to multipart upload through the API route.
 */
export async function uploadEventMediaToR2(
  options: UploadEventMediaOptions
): Promise<UploadedEventMediaResponse> {
  const {
    eventCode,
    file,
    fileName,
    mimeType,
    kind,
    usage,
    dimensions = "",
    source = "upload",
  } = options;

  const endpoint = `/api/events/${encodeURIComponent(eventCode)}/upload-media`;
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
