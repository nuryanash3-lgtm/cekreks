import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { activityLogs, events, eventSettings, type Event } from "@/db/schema";
import {
  type CustomBackgroundMediaItem,
  type DeletedEventMediaResponse,
  DEFAULT_EVENT_IDENTITY_CONFIG,
  normalizeIdentityConfig,
  normalizeOutputConfig,
  type OutputOverlayTemplateItem,
  type PresignedEventMediaResponse,
  type UploadedEventMediaResponse,
} from "@/lib/event-settings-types";
import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_VIDEO_MIMES,
  createPresignedEventMediaUpload,
  deleteEventMediaFile,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  type MediaFilePrefix,
  readEventMediaFromR2,
  saveEventMediaFile,
  StorageConfigError,
  StorageReadOnlyError,
  verifyUploadedEventMediaInR2,
} from "@/lib/media-storage";
import { getSession, type SessionPayload } from "@/lib/session";

type MediaUploadUsage =
  | "background"
  | "logo"
  | "overlay"
  | "concept"
  | "concept-bg"
  | "guest-bg";

function parseMediaUsage(raw: unknown): MediaUploadUsage {
  if (
    raw === "logo" ||
    raw === "overlay" ||
    raw === "concept" ||
    raw === "concept-bg" ||
    raw === "guest-bg"
  ) {
    return raw;
  }
  return "background";
}

function usageToPrefix(usage: MediaUploadUsage): MediaFilePrefix {
  if (usage === "logo") return "logo";
  if (usage === "overlay") return "overlay";
  if (usage === "concept") return "concept";
  return "bg";
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENT_CODE_REGEX = /^[A-Z0-9]{4,12}$/;

function isValidUuid(value: string | undefined): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

async function authorizeEventMediaWrite(
  kodeParam: string
): Promise<
  | { ok: true; session: SessionPayload; event: Event }
  | { ok: false; status: number; error: string }
> {
  const session = await getSession();
  if (!session) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  if (session.role !== "admin" && session.role !== "user") {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  if (!isValidUuid(session.sub)) {
    return {
      ok: false,
      status: 401,
      error: "Sesi pengguna tidak valid. Silakan login ulang.",
    };
  }

  const normalizedCode = decodeURIComponent(kodeParam).trim().toUpperCase();
  if (!EVENT_CODE_REGEX.test(normalizedCode)) {
    return { ok: false, status: 400, error: "Kode event tidak valid." };
  }

  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.code, normalizedCode))
    .limit(1);

  if (!event) {
    return { ok: false, status: 404, error: "Event tidak ditemukan." };
  }

  const canWrite = session.role === "admin" || event.ownerId === session.sub;
  if (!canWrite) {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  return { ok: true, session, event };
}

async function authorizeEventMediaRead(
  kodeParam: string
): Promise<
  | { ok: true; session: SessionPayload | null; event: Event }
  | { ok: false; status: number; error: string }
> {
  const normalizedCode = decodeURIComponent(kodeParam).trim().toUpperCase();
  if (!EVENT_CODE_REGEX.test(normalizedCode)) {
    return { ok: false, status: 400, error: "Kode event tidak valid." };
  }

  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.code, normalizedCode))
    .limit(1);

  if (!event) {
    return { ok: false, status: 404, error: "Event tidak ditemukan." };
  }

  const session = await getSession();
  if (!session) {
    // Allow public event kiosk browsers to proxy public event R2 overlays/photos
    if (event.isPublic) {
      return { ok: true, session: null, event };
    }
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  if (session.role !== "event_guest" && !isValidUuid(session.sub)) {
    return {
      ok: false,
      status: 401,
      error: "Sesi pengguna tidak valid. Silakan login ulang.",
    };
  }

  if (session.role === "event_guest") {
    const guestCode = session.eventCode?.trim().toUpperCase();
    if (!guestCode || guestCode !== event.code.toUpperCase() || !event.isPublic) {
      return { ok: false, status: 403, error: "Forbidden" };
    }
  } else if (session.role === "user") {
    if (event.ownerId !== session.sub && !event.isPublic) {
      return { ok: false, status: 403, error: "Forbidden" };
    }
  } else if (session.role !== "admin") {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  return { ok: true, session, event };
}

export async function GET(
  req: Request,
  context: { params: Promise<{ kode: string }> }
) {
  try {
    const { kode } = await context.params;
    const auth = await authorizeEventMediaRead(kode);
    if (!auth.ok) {
      return NextResponse.json(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const reqUrl = new URL(req.url);
    const proxyUrl = (reqUrl.searchParams.get("proxyUrl") ?? "").trim();
    if (!proxyUrl) {
      return NextResponse.json(
        { ok: false, error: "Parameter proxyUrl wajib diisi." },
        { status: 400 }
      );
    }

    const { buffer, contentType } = await readEventMediaFromR2(
      auth.event.code,
      proxyUrl
    );
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error ? error.message : "Gagal memuat media R2.",
      },
      { status: 400 }
    );
  }
}

async function persistUploadedMediaItem(params: {
  session: SessionPayload;
  event: Event;
  saved: {
    url: string;
    backgroundType: "image" | "video";
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  };
  originalName: string;
  storageProvider: "cloudflare-r2" | "cloudflare-r2-presigned";
  usage?: MediaUploadUsage;
  overlayDimensions?: string;
  overlaySource?: "upload" | "editor";
}): Promise<{
  newItem?: CustomBackgroundMediaItem;
  customBackgrounds?: CustomBackgroundMediaItem[];
  overlayItem?: OutputOverlayTemplateItem;
  customOverlays?: OutputOverlayTemplateItem[];
}> {
  const {
    session,
    event,
    saved,
    originalName,
    storageProvider,
    usage = "background",
    overlayDimensions = "",
    overlaySource = "upload",
  } = params;
  const displayName = originalName.trim() || saved.fileName;

  if (
    usage === "logo" ||
    usage === "concept" ||
    usage === "concept-bg" ||
    usage === "guest-bg"
  ) {
    await db.insert(activityLogs).values({
      userId: session.sub,
      eventId: event.id,
      actorName: session.name,
      action:
        usage === "logo"
          ? "UPLOAD_EVENT_LOGO"
          : usage === "concept"
            ? "UPLOAD_EVENT_CONCEPT_MEDIA"
            : "UPLOAD_EVENT_MEDIA",
      tokensDelta: 0,
      status: "success",
      metadata: {
        code: event.code,
        usage,
        url: saved.url,
        sizeBytes: saved.sizeBytes,
        originalName: displayName,
        storageProvider,
      },
    });
    return {};
  }

  if (usage === "overlay") {
    const overlayItem: OutputOverlayTemplateItem = {
      id: crypto.randomUUID(),
      name: displayName,
      dimensions: overlayDimensions.trim().slice(0, 60),
      url: saved.url,
      source: overlaySource === "editor" ? "editor" : "upload",
      favorite: false,
      createdAt: new Date().toISOString(),
    };

    const customOverlays = await db.transaction(async (tx) => {
      const [existingSettings] = await tx
        .select()
        .from(eventSettings)
        .where(eq(eventSettings.eventId, event.id))
        .limit(1);

      const currentOutput = normalizeOutputConfig(existingSettings?.outputConfig);
      const nextCustomOverlays = [
        overlayItem,
        ...currentOutput.customOverlays.filter((item) => item.url !== overlayItem.url),
      ];
      const nextOutput = {
        ...currentOutput,
        customOverlays: nextCustomOverlays,
      };

      await tx
        .insert(eventSettings)
        .values({
          eventId: event.id,
          outputConfig: nextOutput as unknown as Record<string, unknown>,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: eventSettings.eventId,
          set: {
            outputConfig: nextOutput as unknown as Record<string, unknown>,
            updatedAt: new Date(),
          },
        });

      await tx.insert(activityLogs).values({
        userId: session.sub,
        eventId: event.id,
        actorName: session.name,
        action: "UPLOAD_EVENT_OVERLAY",
        tokensDelta: 0,
        status: "success",
        metadata: {
          code: event.code,
          url: saved.url,
          sizeBytes: saved.sizeBytes,
          originalName: displayName,
          storageProvider,
        },
      });

      return nextCustomOverlays;
    });

    return { overlayItem, customOverlays };
  }

  const newItem: CustomBackgroundMediaItem = {
    id: crypto.randomUUID(),
    url: saved.url,
    type: saved.backgroundType,
    name: displayName,
    createdAt: new Date().toISOString(),
  };

  const customBackgrounds = await db.transaction(async (tx) => {
    const [existingSettings] = await tx
      .select()
      .from(eventSettings)
      .where(eq(eventSettings.eventId, event.id))
      .limit(1);

    const currentIdentity = normalizeIdentityConfig(
      existingSettings?.identityConfig
    );
    const nextCustomBackgrounds = [
      ...currentIdentity.customBackgrounds.filter(
        (item) => item.url !== newItem.url
      ),
      newItem,
    ];
    const nextIdentity = {
      ...currentIdentity,
      customBackgrounds: nextCustomBackgrounds,
    };

    await tx
      .insert(eventSettings)
      .values({
        eventId: event.id,
        identityConfig: nextIdentity as unknown as Record<string, unknown>,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: eventSettings.eventId,
        set: {
          identityConfig: nextIdentity as unknown as Record<string, unknown>,
          updatedAt: new Date(),
        },
      });

    await tx.insert(activityLogs).values({
      userId: session.sub,
      eventId: event.id,
      actorName: session.name,
      action: "UPLOAD_EVENT_MEDIA",
      tokensDelta: 0,
      status: "success",
      metadata: {
        code: event.code,
        url: saved.url,
        backgroundType: saved.backgroundType,
        sizeBytes: saved.sizeBytes,
        originalName: displayName,
        storageProvider,
      },
    });

    return nextCustomBackgrounds;
  });

  return { newItem, customBackgrounds };
}

function validateKindAndMime(
  mimeType: string,
  sizeBytes: number,
  expectedKind?: "image" | "video"
): string | null {
  const isImage = ALLOWED_IMAGE_MIMES.has(mimeType);
  const isVideo = ALLOWED_VIDEO_MIMES.has(mimeType);

  if (expectedKind === "image" && !isImage) {
    return "Format gambar harus PNG, JPG/JPEG, atau WEBP.";
  }
  if (expectedKind === "video" && !isVideo) {
    return "Format video harus MP4 atau WEBM.";
  }
  if (!isImage && !isVideo) {
    return "Tipe file tidak didukung. Gunakan PNG/JPG/WEBP atau MP4/WEBM.";
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return "File kosong tidak dapat diunggah.";
  }
  if (isImage && sizeBytes > MAX_IMAGE_BYTES) {
    return "Ukuran maksimal gambar adalah 2MB.";
  }
  if (isVideo && sizeBytes > MAX_VIDEO_BYTES) {
    return "Ukuran maksimal video adalah 8MB.";
  }
  return null;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ kode: string }> }
) {
  try {
    const { kode } = await context.params;
    const auth = await authorizeEventMediaWrite(kode);
    if (!auth.ok) {
      return NextResponse.json<UploadedEventMediaResponse>(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const { session, event } = auth;
    const contentType = (req.headers.get("content-type") ?? "").toLowerCase();

    // JSON flow: Step 1 ("presign") & Step 3 ("confirm") for direct browser-to-R2 upload
    if (contentType.includes("application/json")) {
      const body = (await req.json().catch(() => null)) as {
        action?: unknown;
        kind?: unknown;
        usage?: unknown;
        mimeType?: unknown;
        sizeBytes?: unknown;
        objectKey?: unknown;
        originalName?: unknown;
        dimensions?: unknown;
        source?: unknown;
      } | null;

      if (!body || typeof body !== "object") {
        return NextResponse.json<UploadedEventMediaResponse>(
          { ok: false, error: "Payload JSON tidak valid." },
          { status: 400 }
        );
      }

      const usage = parseMediaUsage(body.usage);
      const expectedKind =
        usage === "logo" || usage === "overlay" || usage === "concept"
          ? "image"
          : body.kind === "image" || body.kind === "video"
            ? body.kind
            : undefined;
      const prefix = usageToPrefix(usage);

      if (body.action === "presign") {
        const mimeType =
          typeof body.mimeType === "string"
            ? body.mimeType.trim().toLowerCase()
            : "";
        const sizeBytes = Number(body.sizeBytes);

        const validationError = validateKindAndMime(
          mimeType,
          sizeBytes,
          expectedKind
        );
        if (validationError) {
          return NextResponse.json<PresignedEventMediaResponse>(
            { ok: false, error: validationError },
            { status: 400 }
          );
        }

        const presigned = await createPresignedEventMediaUpload({
          eventCode: event.code,
          mimeType,
          sizeBytes,
          expectedKind,
          prefix,
        });

        return NextResponse.json<PresignedEventMediaResponse>({
          ok: true,
          presigned,
        });
      }

      if (body.action === "confirm") {
        const objectKey =
          typeof body.objectKey === "string" ? body.objectKey.trim() : "";
        if (!objectKey) {
          return NextResponse.json<UploadedEventMediaResponse>(
            { ok: false, error: "Object key media wajib diberikan." },
            { status: 400 }
          );
        }

        const originalName =
          typeof body.originalName === "string" ? body.originalName.trim() : "";

        let verified;
        try {
          verified = await verifyUploadedEventMediaInR2({
            eventCode: event.code,
            objectKey,
            expectedKind,
          });
        } catch (err) {
          if (err instanceof StorageConfigError) {
            throw err;
          }
          return NextResponse.json<UploadedEventMediaResponse>(
            {
              ok: false,
              error:
                err instanceof Error
                  ? err.message
                  : "Gagal memverifikasi file di Cloudflare R2.",
            },
            { status: 400 }
          );
        }

        const overlayDimensions =
          typeof body.dimensions === "string" ? body.dimensions : "";
        const overlaySource = body.source === "editor" ? "editor" : "upload";

        const {
          newItem,
          customBackgrounds,
          overlayItem,
          customOverlays,
        } = await persistUploadedMediaItem({
          session,
          event,
          saved: verified,
          originalName,
          storageProvider: "cloudflare-r2-presigned",
          usage,
          overlayDimensions,
          overlaySource,
        });

        return NextResponse.json<UploadedEventMediaResponse>({
          ok: true,
          media: {
            url: verified.url,
            backgroundType: verified.backgroundType,
            fileName: verified.fileName,
            originalName: originalName || verified.fileName,
            mimeType: verified.mimeType,
            sizeBytes: verified.sizeBytes,
          },
          ...(newItem ? { item: newItem } : {}),
          ...(customBackgrounds ? { customBackgrounds } : {}),
          ...(overlayItem ? { overlayItem } : {}),
          ...(customOverlays ? { customOverlays } : {}),
        });
      }

      return NextResponse.json<UploadedEventMediaResponse>(
        { ok: false, error: "Action upload tidak valid." },
        { status: 400 }
      );
    }

    // Legacy multipart/form-data fallback for direct server upload
    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json<UploadedEventMediaResponse>(
        { ok: false, error: "Payload multipart/form-data tidak valid." },
        { status: 400 }
      );
    }

    const rawFile = formData.get("file");
    if (!(rawFile instanceof File) || rawFile.size === 0) {
      return NextResponse.json<UploadedEventMediaResponse>(
        { ok: false, error: "File media wajib dipilih dan tidak boleh kosong." },
        { status: 400 }
      );
    }

    const rawKind = formData.get("kind");
    const rawUsage = formData.get("usage");
    const usage = parseMediaUsage(rawUsage);
    const expectedKind =
      usage === "logo" || usage === "overlay" || usage === "concept"
        ? "image"
        : rawKind === "image" || rawKind === "video"
          ? rawKind
          : undefined;
    const prefix = usageToPrefix(usage);
    const rawDimensions = formData.get("dimensions");
    const overlayDimensions =
      typeof rawDimensions === "string" ? rawDimensions : "";
    const overlaySource =
      formData.get("source") === "editor" ? "editor" : "upload";

    const mimeType = rawFile.type.trim().toLowerCase();
    const validationError = validateKindAndMime(
      mimeType,
      rawFile.size,
      expectedKind
    );
    if (validationError) {
      return NextResponse.json<UploadedEventMediaResponse>(
        { ok: false, error: validationError },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await rawFile.arrayBuffer());
    const saved = await saveEventMediaFile({
      eventCode: event.code,
      buffer,
      mimeType,
      expectedKind,
      prefix,
    });

    const {
      newItem,
      customBackgrounds,
      overlayItem,
      customOverlays,
    } = await persistUploadedMediaItem({
      session,
      event,
      saved,
      originalName: rawFile.name,
      storageProvider: "cloudflare-r2",
      usage,
      overlayDimensions,
      overlaySource,
    });

    return NextResponse.json<UploadedEventMediaResponse>({
      ok: true,
      media: {
        url: saved.url,
        backgroundType: saved.backgroundType,
        fileName: saved.fileName,
        originalName: rawFile.name,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
      },
      ...(newItem ? { item: newItem } : {}),
      ...(customBackgrounds ? { customBackgrounds } : {}),
      ...(overlayItem ? { overlayItem } : {}),
      ...(customOverlays ? { customOverlays } : {}),
    });
  } catch (error) {
    if (
      error instanceof StorageConfigError ||
      error instanceof StorageReadOnlyError
    ) {
      return NextResponse.json<UploadedEventMediaResponse>(
        { ok: false, error: error.message },
        { status: 503 }
      );
    }
    console.error("POST /api/events/[kode]/upload-media error:", error);
    return NextResponse.json<UploadedEventMediaResponse>(
      { ok: false, error: "Gagal mengunggah media event." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ kode: string }> }
) {
  try {
    const { kode } = await context.params;
    const auth = await authorizeEventMediaWrite(kode);
    if (!auth.ok) {
      return NextResponse.json<DeletedEventMediaResponse>(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const { session, event } = auth;
    const reqUrl = new URL(req.url);
    const body = (await req.json().catch(() => null)) as { url?: unknown } | null;
    const targetUrl =
      typeof body?.url === "string"
        ? body.url.trim()
        : (reqUrl.searchParams.get("url") ?? "").trim();

    if (!targetUrl) {
      return NextResponse.json<DeletedEventMediaResponse>(
        { ok: false, error: "URL media yang akan dihapus wajib diberikan." },
        { status: 400 }
      );
    }

    await deleteEventMediaFile(event.code, targetUrl);

    const { updatedIdentity, updatedOutput } = await db.transaction(
      async (tx) => {
        const [existingSettings] = await tx
          .select()
          .from(eventSettings)
          .where(eq(eventSettings.eventId, event.id))
          .limit(1);

        const currentIdentity = normalizeIdentityConfig(
          existingSettings?.identityConfig
        );
        const nextCustomBackgrounds = currentIdentity.customBackgrounds.filter(
          (item) => item.url !== targetUrl
        );
        const wasActiveBgDeleted = currentIdentity.backgroundValue === targetUrl;

        const nextIdentity = {
          ...currentIdentity,
          ...(wasActiveBgDeleted
            ? {
                backgroundType: DEFAULT_EVENT_IDENTITY_CONFIG.backgroundType,
                backgroundValue: DEFAULT_EVENT_IDENTITY_CONFIG.backgroundValue,
                backgroundName: DEFAULT_EVENT_IDENTITY_CONFIG.backgroundName,
              }
            : {}),
          customBackgrounds: nextCustomBackgrounds,
        };

        const currentOutput = normalizeOutputConfig(
          existingSettings?.outputConfig
        );
        const nextCustomOverlays = currentOutput.customOverlays.filter(
          (item) => item.url !== targetUrl
        );
        const wasActiveOverlayDeleted = currentOutput.overlayUrl === targetUrl;

        const nextOutput = {
          ...currentOutput,
          ...(wasActiveOverlayDeleted
            ? {
                overlayUrl: "",
                overlayName: "",
                overlayDimensions: "",
              }
            : {}),
          customOverlays: nextCustomOverlays,
        };

        await tx
          .insert(eventSettings)
          .values({
            eventId: event.id,
            identityConfig: nextIdentity as unknown as Record<string, unknown>,
            outputConfig: nextOutput as unknown as Record<string, unknown>,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: eventSettings.eventId,
            set: {
              identityConfig: nextIdentity as unknown as Record<
                string,
                unknown
              >,
              outputConfig: nextOutput as unknown as Record<string, unknown>,
              updatedAt: new Date(),
            },
          });

        await tx.insert(activityLogs).values({
          userId: session.sub,
          eventId: event.id,
          actorName: session.name,
          action: "DELETE_EVENT_MEDIA",
          tokensDelta: 0,
          status: "success",
          metadata: {
            code: event.code,
            deletedUrl: targetUrl,
          },
        });

        return { updatedIdentity: nextIdentity, updatedOutput: nextOutput };
      }
    );

    return NextResponse.json<DeletedEventMediaResponse>({
      ok: true,
      deletedUrl: targetUrl,
      identityConfig: updatedIdentity,
      outputConfig: updatedOutput,
    });
  } catch (error) {
    if (
      error instanceof StorageConfigError ||
      error instanceof StorageReadOnlyError
    ) {
      return NextResponse.json<DeletedEventMediaResponse>(
        { ok: false, error: error.message },
        { status: 503 }
      );
    }
    console.error("DELETE /api/events/[kode]/upload-media error:", error);
    return NextResponse.json<DeletedEventMediaResponse>(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Gagal menghapus media event.",
      },
      { status: 400 }
    );
  }
}
