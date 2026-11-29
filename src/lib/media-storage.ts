import crypto from "node:crypto";
import { unlink } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 8 * 1024 * 1024;

export const ALLOWED_IMAGE_MIMES = new Map<string, string>([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
]);

export const ALLOWED_VIDEO_MIMES = new Map<string, string>([
  ["video/mp4", "mp4"],
  ["video/webm", "webm"],
]);

const EVENT_CODE_REGEX = /^[A-Z0-9]{4,12}$/;
const SAFE_MEDIA_FILENAME_REGEX =
  /^bg-[0-9]+-[a-f0-9]+\.(png|jpg|webp|mp4|webm)$/i;

/**
 * Thrown when local filesystem writes fail on read-only serverless runtimes.
 */
export class StorageReadOnlyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageReadOnlyError";
  }
}

/**
 * Thrown when Cloudflare R2 credentials or bucket configuration are missing.
 */
export class StorageConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageConfigError";
  }
}

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
  publicOrigin: string;
  endpoint: string;
}

let cachedClientKey = "";
let cachedClient: S3Client | null = null;

function getR2Config(): R2Config {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() ?? "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() ?? "";
  const bucket = process.env.R2_BUCKET_NAME?.trim() ?? "";
  const publicUrl = (
    process.env.R2_PUBLIC_URL ??
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL ??
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  if (
    !accountId ||
    !accessKeyId ||
    !secretAccessKey ||
    !bucket ||
    !publicUrl
  ) {
    throw new StorageConfigError(
      "Konfigurasi Cloudflare R2 belum lengkap. Pastikan R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, dan R2_PUBLIC_URL sudah diatur di environment."
    );
  }

  let publicOrigin: string;
  try {
    const parsed = new URL(publicUrl);
    if (parsed.protocol !== "https:") {
      throw new Error("R2_PUBLIC_URL harus menggunakan https://");
    }
    publicOrigin = parsed.origin;
  } catch {
    throw new StorageConfigError(
      "R2_PUBLIC_URL tidak valid. Contoh: https://pub-xxxx.r2.dev atau https://cdn.domainanda.com"
    );
  }

  const endpoint =
    process.env.R2_ENDPOINT?.trim().replace(/\/+$/, "") ||
    `https://${accountId}.r2.cloudflarestorage.com`;

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicUrl,
    publicOrigin,
    endpoint,
  };
}

function getR2Client(config: R2Config): S3Client {
  const key = `${config.endpoint}|${config.accessKeyId}|${config.secretAccessKey}`;
  if (!cachedClient || cachedClientKey !== key) {
    cachedClient = new S3Client({
      region: "auto",
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
    cachedClientKey = key;
  }
  return cachedClient;
}

function resolveValidatedMedia(
  mimeType: string,
  sizeBytes: number,
  expectedKind?: "image" | "video"
): { backgroundType: "image" | "video"; ext: string } {
  const normalizedMime = mimeType.trim().toLowerCase();
  const imageExt = ALLOWED_IMAGE_MIMES.get(normalizedMime);
  const videoExt = ALLOWED_VIDEO_MIMES.get(normalizedMime);

  if (expectedKind === "image" && !imageExt) {
    throw new Error("Format gambar harus PNG, JPG/JPEG, atau WEBP.");
  }
  if (expectedKind === "video" && !videoExt) {
    throw new Error("Format video harus MP4 atau WEBM.");
  }

  if (imageExt) {
    if (sizeBytes > MAX_IMAGE_BYTES) {
      throw new Error("Ukuran maksimal gambar adalah 2MB.");
    }
    return { backgroundType: "image", ext: imageExt };
  }

  if (videoExt) {
    if (sizeBytes > MAX_VIDEO_BYTES) {
      throw new Error("Ukuran maksimal video adalah 8MB.");
    }
    return { backgroundType: "video", ext: videoExt };
  }

  throw new Error(
    "Tipe file tidak didukung. Gunakan PNG/JPG/WEBP atau MP4/WEBM."
  );
}

/**
 * Persists an uploaded event background media file directly to Cloudflare R2 object storage.
 */
export async function saveEventMediaFile(params: {
  eventCode: string;
  buffer: Buffer;
  mimeType: string;
  expectedKind?: "image" | "video";
}): Promise<{
  url: string;
  backgroundType: "image" | "video";
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}> {
  const normalizedCode = params.eventCode.trim().toUpperCase();
  if (!EVENT_CODE_REGEX.test(normalizedCode)) {
    throw new Error("Kode event tidak valid.");
  }

  if (!params.buffer || params.buffer.byteLength === 0) {
    throw new Error("File kosong tidak dapat diunggah.");
  }

  const normalizedMime = params.mimeType.trim().toLowerCase();
  const { backgroundType, ext } = resolveValidatedMedia(
    normalizedMime,
    params.buffer.byteLength,
    params.expectedKind
  );

  const config = getR2Config();
  const client = getR2Client(config);

  const fileName = `bg-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  const objectKey = `uploads/events/${normalizedCode}/${fileName}`;

  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: objectKey,
      Body: params.buffer,
      ContentType: normalizedMime,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );

  return {
    url: `${config.publicUrl}/${objectKey}`,
    backgroundType,
    fileName,
    mimeType: normalizedMime,
    sizeBytes: params.buffer.byteLength,
  };
}

/**
 * Deletes an uploaded event media file from Cloudflare R2 (or legacy local storage).
 */
export async function deleteEventMediaFile(
  eventCode: string,
  mediaUrl: string
): Promise<void> {
  const normalizedCode = eventCode.trim().toUpperCase();
  if (!EVENT_CODE_REGEX.test(normalizedCode)) {
    throw new Error("Kode event tidak valid.");
  }

  const expectedPrefix = `/uploads/events/${normalizedCode}/`;

  // Support deleting legacy local files cleanly
  if (mediaUrl.startsWith(expectedPrefix)) {
    const fileName = mediaUrl.slice(expectedPrefix.length);
    if (!SAFE_MEDIA_FILENAME_REGEX.test(fileName)) {
      throw new Error("Nama file media tidak valid.");
    }

    const targetPath = path.join(
      process.cwd(),
      "public",
      "uploads",
      "events",
      normalizedCode,
      fileName
    );

    try {
      await unlink(targetPath);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code;
      if (
        code === "ENOENT" ||
        code === "EROFS" ||
        code === "EACCES" ||
        code === "EPERM"
      ) {
        return;
      }
      throw err;
    }
    return;
  }

  const config = getR2Config();

  let parsed: URL;
  try {
    parsed = new URL(mediaUrl);
  } catch {
    throw new Error("Path file media tidak valid untuk event ini.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("URL file media tidak valid.");
  }

  const basePathname = new URL(config.publicUrl).pathname.replace(/\/+$/, "");
  const expectedR2PathnamePrefix = `${basePathname}${expectedPrefix}`;

  const isAllowedHost =
    parsed.origin === config.publicOrigin ||
    parsed.hostname.endsWith(".r2.dev");

  if (!isAllowedHost) {
    throw new Error("Domain file media tidak sesuai dengan konfigurasi R2.");
  }

  let fileName: string;
  if (parsed.pathname.startsWith(expectedR2PathnamePrefix)) {
    fileName = parsed.pathname.slice(expectedR2PathnamePrefix.length);
  } else if (parsed.pathname.startsWith(expectedPrefix)) {
    fileName = parsed.pathname.slice(expectedPrefix.length);
  } else {
    throw new Error("Path file media tidak valid untuk event ini.");
  }

  if (!SAFE_MEDIA_FILENAME_REGEX.test(fileName)) {
    throw new Error("Nama file media tidak valid.");
  }

  const objectKey = `uploads/events/${normalizedCode}/${fileName}`;
  const client = getR2Client(config);

  await client.send(
    new DeleteObjectCommand({
      Bucket: config.bucket,
      Key: objectKey,
    })
  );
}
