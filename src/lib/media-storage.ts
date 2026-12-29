import crypto from "node:crypto";
import { rm, unlink } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_BOOTH_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 8 * 1024 * 1024;
export const PRESIGNED_UPLOAD_TTL_SECONDS = 120;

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
  /^(bg|logo|overlay|concept|photo|original)-[0-9]+-[a-f0-9]+\.(png|jpg|webp|mp4|webm)$/i;

export type MediaFilePrefix =
  | "bg"
  | "logo"
  | "overlay"
  | "concept"
  | "photo"
  | "original";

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
      // Disable automatic CRC32 query params on presigned PUT URLs so browser uploads work cleanly.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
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
  expectedKind?: "image" | "video",
  maxImageBytesOverride?: number
): { backgroundType: "image" | "video"; ext: string } {
  const normalizedMime = mimeType.trim().toLowerCase();
  const imageExt = ALLOWED_IMAGE_MIMES.get(normalizedMime);
  const videoExt = ALLOWED_VIDEO_MIMES.get(normalizedMime);
  const effectiveMaxImageBytes = maxImageBytesOverride ?? MAX_IMAGE_BYTES;

  if (expectedKind === "image" && !imageExt) {
    throw new Error("Format gambar harus PNG, JPG/JPEG, atau WEBP.");
  }
  if (expectedKind === "video" && !videoExt) {
    throw new Error("Format video harus MP4 atau WEBM.");
  }

  if (imageExt) {
    if (sizeBytes <= 0) {
      throw new Error("File kosong tidak dapat diunggah.");
    }
    if (sizeBytes > effectiveMaxImageBytes) {
      throw new Error(
        `Ukuran maksimal gambar adalah ${Math.round(effectiveMaxImageBytes / (1024 * 1024))}MB.`
      );
    }
    return { backgroundType: "image", ext: imageExt };
  }

  if (videoExt) {
    if (sizeBytes <= 0) {
      throw new Error("File kosong tidak dapat diunggah.");
    }
    if (sizeBytes > MAX_VIDEO_BYTES) {
      throw new Error("Ukuran maksimal video adalah 8MB.");
    }
    return { backgroundType: "video", ext: videoExt };
  }

  throw new Error(
    "Tipe file tidak didukung. Gunakan PNG/JPG/WEBP atau MP4/WEBM."
  );
}

function normalizeAndValidateEventCode(eventCode: string): string {
  const normalizedCode = eventCode.trim().toUpperCase();
  if (!EVENT_CODE_REGEX.test(normalizedCode)) {
    throw new Error("Kode event tidak valid.");
  }
  return normalizedCode;
}

const MASTER_CONCEPTS_PREFIX = "uploads/master-concepts/";

async function createPresignedR2UploadForDirectory(params: {
  directoryPrefix: string;
  mimeType: string;
  sizeBytes: number;
  expectedKind?: "image" | "video";
  prefix?: MediaFilePrefix;
  maxImageBytes?: number;
}): Promise<{
  uploadUrl: string;
  publicUrl: string;
  objectKey: string;
  fileName: string;
  backgroundType: "image" | "video";
  mimeType: string;
  expiresInSeconds: number;
}> {
  const normalizedMime = params.mimeType.trim().toLowerCase();
  const { backgroundType, ext } = resolveValidatedMedia(
    normalizedMime,
    params.sizeBytes,
    params.expectedKind,
    params.maxImageBytes
  );

  const config = getR2Config();
  const client = getR2Client(config);

  const prefix = params.prefix ?? "bg";
  const fileName = `${prefix}-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  const objectKey = `${params.directoryPrefix}${fileName}`;

  const uploadUrl = await getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: objectKey,
      ContentType: normalizedMime,
    }),
    { expiresIn: PRESIGNED_UPLOAD_TTL_SECONDS }
  );

  return {
    uploadUrl,
    publicUrl: `${config.publicUrl}/${objectKey}`,
    objectKey,
    fileName,
    backgroundType,
    mimeType: normalizedMime,
    expiresInSeconds: PRESIGNED_UPLOAD_TTL_SECONDS,
  };
}

async function verifyUploadedR2ObjectForDirectory(params: {
  directoryPrefix: string;
  objectKey: string;
  expectedKind?: "image" | "video";
  expectedPrefix?: MediaFilePrefix;
  maxImageBytes?: number;
  invalidPrefixMessage: string;
}): Promise<{
  url: string;
  objectKey: string;
  fileName: string;
  backgroundType: "image" | "video";
  mimeType: string;
  sizeBytes: number;
}> {
  const trimmedKey = params.objectKey.trim();
  if (!trimmedKey.startsWith(params.directoryPrefix)) {
    throw new Error(params.invalidPrefixMessage);
  }

  const fileName = trimmedKey.slice(params.directoryPrefix.length);
  if (!SAFE_MEDIA_FILENAME_REGEX.test(fileName)) {
    throw new Error("Nama file media tidak valid.");
  }
  if (
    params.expectedPrefix &&
    !fileName.startsWith(`${params.expectedPrefix}-`)
  ) {
    throw new Error("Prefix file media tidak sesuai.");
  }

  const config = getR2Config();
  const client = getR2Client(config);

  let head;
  try {
    head = await client.send(
      new HeadObjectCommand({
        Bucket: config.bucket,
        Key: trimmedKey,
      })
    );
  } catch {
    throw new Error("File belum ditemukan di Cloudflare R2. Silakan upload ulang.");
  }

  const sizeBytes = head.ContentLength ?? 0;
  const mimeType = (head.ContentType ?? "").trim().toLowerCase();

  try {
    const { backgroundType } = resolveValidatedMedia(
      mimeType,
      sizeBytes,
      params.expectedKind,
      params.maxImageBytes
    );

    return {
      url: `${config.publicUrl}/${trimmedKey}`,
      objectKey: trimmedKey,
      fileName,
      backgroundType,
      mimeType,
      sizeBytes,
    };
  } catch (err) {
    // Clean up oversized or mismatched objects immediately so R2 cannot be abused.
    await client
      .send(
        new DeleteObjectCommand({
          Bucket: config.bucket,
          Key: trimmedKey,
        })
      )
      .catch(() => {});
    throw err;
  }
}

async function saveR2MediaFileForDirectory(params: {
  directoryPrefix: string;
  buffer: Buffer;
  mimeType: string;
  expectedKind?: "image" | "video";
  prefix?: MediaFilePrefix;
  maxImageBytes?: number;
}): Promise<{
  url: string;
  objectKey: string;
  backgroundType: "image" | "video";
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}> {
  if (!params.buffer || params.buffer.byteLength === 0) {
    throw new Error("File kosong tidak dapat diunggah.");
  }

  const normalizedMime = params.mimeType.trim().toLowerCase();
  const { backgroundType, ext } = resolveValidatedMedia(
    normalizedMime,
    params.buffer.byteLength,
    params.expectedKind,
    params.maxImageBytes
  );

  const config = getR2Config();
  const client = getR2Client(config);

  const prefix = params.prefix ?? "bg";
  const fileName = `${prefix}-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  const objectKey = `${params.directoryPrefix}${fileName}`;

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
    objectKey,
    backgroundType,
    fileName,
    mimeType: normalizedMime,
    sizeBytes: params.buffer.byteLength,
  };
}

/**
 * Generates a short-lived Cloudflare R2 presigned PUT URL for direct browser-to-R2 uploads.
 */
export async function createPresignedEventMediaUpload(params: {
  eventCode: string;
  mimeType: string;
  sizeBytes: number;
  expectedKind?: "image" | "video";
  prefix?: MediaFilePrefix;
  maxImageBytes?: number;
}): Promise<{
  uploadUrl: string;
  publicUrl: string;
  objectKey: string;
  fileName: string;
  backgroundType: "image" | "video";
  mimeType: string;
  expiresInSeconds: number;
}> {
  const normalizedCode = normalizeAndValidateEventCode(params.eventCode);
  return createPresignedR2UploadForDirectory({
    directoryPrefix: `uploads/events/${normalizedCode}/`,
    mimeType: params.mimeType,
    sizeBytes: params.sizeBytes,
    expectedKind: params.expectedKind,
    prefix: params.prefix,
    maxImageBytes: params.maxImageBytes,
  });
}

/**
 * Verifies an object uploaded via presigned PUT URL against event prefix, MIME type, and size limits.
 */
export async function verifyUploadedEventMediaInR2(params: {
  eventCode: string;
  objectKey: string;
  expectedKind?: "image" | "video";
  expectedPrefix?: MediaFilePrefix;
  maxImageBytes?: number;
}): Promise<{
  url: string;
  objectKey: string;
  fileName: string;
  backgroundType: "image" | "video";
  mimeType: string;
  sizeBytes: number;
}> {
  const normalizedCode = normalizeAndValidateEventCode(params.eventCode);
  return verifyUploadedR2ObjectForDirectory({
    directoryPrefix: `uploads/events/${normalizedCode}/`,
    objectKey: params.objectKey,
    expectedKind: params.expectedKind,
    expectedPrefix: params.expectedPrefix,
    maxImageBytes: params.maxImageBytes,
    invalidPrefixMessage: "Object key media tidak valid untuk event ini.",
  });
}

/**
 * Persists an uploaded event background media file directly to Cloudflare R2 object storage.
 */
export async function saveEventMediaFile(params: {
  eventCode: string;
  buffer: Buffer;
  mimeType: string;
  expectedKind?: "image" | "video";
  prefix?: MediaFilePrefix;
  maxImageBytes?: number;
}): Promise<{
  url: string;
  objectKey: string;
  backgroundType: "image" | "video";
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}> {
  const normalizedCode = normalizeAndValidateEventCode(params.eventCode);
  return saveR2MediaFileForDirectory({
    directoryPrefix: `uploads/events/${normalizedCode}/`,
    buffer: params.buffer,
    mimeType: params.mimeType,
    expectedKind: params.expectedKind,
    prefix: params.prefix,
    maxImageBytes: params.maxImageBytes,
  });
}

/**
 * Generates a short-lived Cloudflare R2 presigned PUT URL for admin master concept images.
 */
export async function createPresignedAdminConceptUpload(params: {
  mimeType: string;
  sizeBytes: number;
}) {
  return createPresignedR2UploadForDirectory({
    directoryPrefix: MASTER_CONCEPTS_PREFIX,
    mimeType: params.mimeType,
    sizeBytes: params.sizeBytes,
    expectedKind: "image",
    prefix: "concept",
  });
}

/**
 * Verifies an admin master concept image uploaded via presigned PUT URL in Cloudflare R2.
 */
export async function verifyUploadedAdminConceptInR2(params: {
  objectKey: string;
}) {
  return verifyUploadedR2ObjectForDirectory({
    directoryPrefix: MASTER_CONCEPTS_PREFIX,
    objectKey: params.objectKey,
    expectedKind: "image",
    expectedPrefix: "concept",
    invalidPrefixMessage: "Object key media tidak valid untuk master concept.",
  });
}

/**
 * Persists an admin master concept image directly to Cloudflare R2 storage.
 */
export async function saveAdminConceptMediaFile(params: {
  buffer: Buffer;
  mimeType: string;
}) {
  return saveR2MediaFileForDirectory({
    directoryPrefix: MASTER_CONCEPTS_PREFIX,
    buffer: params.buffer,
    mimeType: params.mimeType,
    expectedKind: "image",
    prefix: "concept",
  });
}

function resolveR2ObjectKeyFromUrl(
  eventCode: string,
  mediaUrl: string
): { config: R2Config; objectKey: string } {
  const normalizedCode = normalizeAndValidateEventCode(eventCode);
  const expectedPrefix = `/uploads/events/${normalizedCode}/`;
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

  return {
    config,
    objectKey: `uploads/events/${normalizedCode}/${fileName}`,
  };
}

/**
 * Reads an uploaded event media object from Cloudflare R2 for safe same-origin canvas composition.
 */
export async function readEventMediaFromR2(
  eventCode: string,
  mediaUrl: string
): Promise<{ buffer: Uint8Array; contentType: string }> {
  const { config, objectKey } = resolveR2ObjectKeyFromUrl(eventCode, mediaUrl);
  const client = getR2Client(config);

  const output = await client.send(
    new GetObjectCommand({
      Bucket: config.bucket,
      Key: objectKey,
    })
  );

  if (!output.Body) {
    throw new Error("Objek media kosong di R2.");
  }

  const buffer = await output.Body.transformToByteArray();
  return {
    buffer,
    contentType: output.ContentType || "application/octet-stream",
  };
}

/**
 * Deletes an uploaded event media file from Cloudflare R2 (or legacy local storage).
 */
export async function deleteEventMediaFile(
  eventCode: string,
  mediaUrl: string
): Promise<void> {
  const normalizedCode = normalizeAndValidateEventCode(eventCode);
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

  const { config, objectKey } = resolveR2ObjectKeyFromUrl(eventCode, mediaUrl);
  const client = getR2Client(config);

  await client.send(
    new DeleteObjectCommand({
      Bucket: config.bucket,
      Key: objectKey,
    })
  );
}

/**
 * Returns true if the given storageKey or fileUrl points to storage managed
 * by this app for the event (R2 object key, R2 URL, or legacy local upload).
 */
export function isManagedEventMedia(params: {
  eventCode: string;
  storageKey?: string | null;
  fileUrl: string;
}): boolean {
  const normalizedCode = normalizeAndValidateEventCode(params.eventCode);
  const expectedPrefix = `uploads/events/${normalizedCode}/`;
  const trimmedKey = (params.storageKey ?? "").trim();
  const trimmedUrl = params.fileUrl.trim();

  if (trimmedKey.startsWith("external:") || trimmedUrl.startsWith("data:")) {
    return false;
  }
  if (trimmedKey.startsWith(expectedPrefix)) {
    return true;
  }
  if (trimmedUrl.startsWith(`/${expectedPrefix}`)) {
    return true;
  }
  try {
    resolveR2ObjectKeyFromUrl(normalizedCode, trimmedUrl);
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads an event media object from Cloudflare R2 by storageKey or fileUrl.
 */
export async function readEventMediaByKeyOrUrl(params: {
  eventCode: string;
  storageKey?: string | null;
  fileUrl: string;
}): Promise<{ buffer: Uint8Array; contentType: string }> {
  const normalizedCode = normalizeAndValidateEventCode(params.eventCode);
  const expectedPrefix = `uploads/events/${normalizedCode}/`;
  const trimmedKey = (params.storageKey ?? "").trim();

  if (trimmedKey.startsWith(expectedPrefix)) {
    const fileName = trimmedKey.slice(expectedPrefix.length);
    if (
      !fileName ||
      fileName.includes("..") ||
      fileName.includes("/") ||
      fileName.includes("\\")
    ) {
      throw new Error("Nama file media tidak valid.");
    }

    const config = getR2Config();
    const client = getR2Client(config);
    const output = await client.send(
      new GetObjectCommand({
        Bucket: config.bucket,
        Key: trimmedKey,
      })
    );
    if (!output.Body) {
      throw new Error("Objek media kosong di R2.");
    }
    const buffer = await output.Body.transformToByteArray();
    return {
      buffer,
      contentType: output.ContentType || "application/octet-stream",
    };
  }

  return readEventMediaFromR2(normalizedCode, params.fileUrl);
}

/**
 * Deletes an event media object from Cloudflare R2 by its persisted storageKey
 * (or falls back to URL-based resolution / legacy local storage deletion).
 */
export async function deleteEventMediaByKeyOrUrl(params: {
  eventCode: string;
  storageKey?: string | null;
  fileUrl: string;
}): Promise<void> {
  const normalizedCode = normalizeAndValidateEventCode(params.eventCode);
  const expectedPrefix = `uploads/events/${normalizedCode}/`;
  const trimmedKey = (params.storageKey ?? "").trim();

  if (params.fileUrl.startsWith(`/${expectedPrefix}`)) {
    await deleteEventMediaFile(normalizedCode, params.fileUrl);
    return;
  }

  if (trimmedKey.startsWith(expectedPrefix)) {
    const fileName = trimmedKey.slice(expectedPrefix.length);
    if (
      !fileName ||
      fileName.includes("..") ||
      fileName.includes("/") ||
      fileName.includes("\\")
    ) {
      throw new Error("Nama file media tidak valid.");
    }

    const config = getR2Config();
    const client = getR2Client(config);

    await client.send(
      new DeleteObjectCommand({
        Bucket: config.bucket,
        Key: trimmedKey,
      })
    );
    return;
  }

  await deleteEventMediaFile(normalizedCode, params.fileUrl);
}

/**
 * Deletes all uploaded media objects for a given event code from Cloudflare R2
 * (prefix `uploads/events/{CODE}/`) and any legacy local upload directory.
 */
export async function deleteAllEventMediaFiles(
  eventCode: string
): Promise<{ deletedCount: number }> {
  const normalizedCode = normalizeAndValidateEventCode(eventCode);
  const prefix = `uploads/events/${normalizedCode}/`;

  // Clean up legacy local uploads directory if present
  const localDir = path.join(
    process.cwd(),
    "public",
    "uploads",
    "events",
    normalizedCode
  );
  try {
    await rm(localDir, { recursive: true, force: true });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code;
    if (
      code !== "ENOENT" &&
      code !== "EROFS" &&
      code !== "EACCES" &&
      code !== "EPERM"
    ) {
      throw err;
    }
  }

  const config = getR2Config();
  const client = getR2Client(config);

  let deletedCount = 0;
  let continuationToken: string | undefined;

  do {
    const listed = await client.send(
      new ListObjectsV2Command({
        Bucket: config.bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      })
    );

    const keys = (listed.Contents ?? [])
      .map((item) => item.Key)
      .filter((key): key is string => typeof key === "string" && key.startsWith(prefix));

    if (keys.length > 0) {
      const result = await client.send(
        new DeleteObjectsCommand({
          Bucket: config.bucket,
          Delete: {
            Objects: keys.map((Key) => ({ Key })),
            Quiet: false,
          },
        })
      );
      deletedCount += (result.Deleted ?? []).length;
      if (result.Errors && result.Errors.length > 0) {
        const firstErr = result.Errors[0];
        throw new Error(
          `Gagal menghapus sebagian objek R2 (${firstErr.Key ?? "unknown"}: ${firstErr.Message ?? firstErr.Code ?? "error"}).`
        );
      }
    }

    continuationToken = listed.IsTruncated
      ? listed.NextContinuationToken
      : undefined;
  } while (continuationToken);

  return { deletedCount };
}
