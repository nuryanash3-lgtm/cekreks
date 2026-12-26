import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  activityLogs,
  boothMedia,
  boothSessions,
  eventConcepts,
  type BoothMedia,
  type BoothSession,
} from "@/db/schema";
import {
  formatRelativeTimestamp,
  type EventGalleryApiResponse,
  type GalleryPhotoItem,
} from "@/lib/booth-composite";
import { authorizeEventAccess, isValidUuid } from "@/lib/event-api-auth";
import {
  createPresignedEventMediaUpload,
  deleteEventMediaByKeyOrUrl,
  MAX_BOOTH_IMAGE_BYTES,
  saveEventMediaFile,
  StorageConfigError,
  StorageReadOnlyError,
  verifyUploadedEventMediaInR2,
} from "@/lib/media-storage";

const DATA_IMAGE_REGEX = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([a-z0-9+/=]+)$/i;

function generateSessionCode(eventCode: string): string {
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${eventCode}-${rand}`;
}

function parseDataImageUrl(
  dataUrl: string
): { mimeType: string; buffer: Buffer } | null {
  const match = dataUrl.trim().match(DATA_IMAGE_REGEX);
  if (!match) return null;
  let mimeType = match[1].toLowerCase();
  if (mimeType === "image/jpg") mimeType = "image/jpeg";
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.byteLength === 0) return null;
  return { mimeType, buffer };
}

function isAllowedExternalUrl(raw: string): boolean {
  if (raw.startsWith("/uploads/events/") && !raw.includes("..")) {
    return true;
  }
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

async function persistBoothImageInput(params: {
  eventCode: string;
  rawImage: string;
  prefix: "photo" | "original";
}): Promise<{
  url: string;
  storageKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}> {
  const trimmed = params.rawImage.trim();
  const parsedData = parseDataImageUrl(trimmed);

  if (parsedData) {
    const saved = await saveEventMediaFile({
      eventCode: params.eventCode,
      buffer: parsedData.buffer,
      mimeType: parsedData.mimeType,
      expectedKind: "image",
      prefix: params.prefix,
      maxImageBytes: MAX_BOOTH_IMAGE_BYTES,
    });
    return {
      url: saved.url,
      storageKey: saved.objectKey,
      fileName: saved.fileName,
      mimeType: saved.mimeType,
      sizeBytes: saved.sizeBytes,
    };
  }

  if (isAllowedExternalUrl(trimmed)) {
    const extMatch = trimmed.match(/\.(png|jpg|jpeg|webp)(?:\?|$)/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : "jpg";
    const fileName = `${params.prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
    return {
      url: trimmed,
      storageKey: `external:${fileName}`,
      fileName,
      mimeType: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg",
      sizeBytes: 0,
    };
  }

  throw new Error("Format gambar hasil foto tidak valid.");
}

function buildGalleryItems(
  sessions: BoothSession[],
  mediaRows: BoothMedia[]
): GalleryPhotoItem[] {
  const mediaBySession = new Map<string, BoothMedia[]>();
  const orphanMedia: BoothMedia[] = [];

  for (const row of mediaRows) {
    if (row.sessionId) {
      const list = mediaBySession.get(row.sessionId) ?? [];
      list.push(row);
      mediaBySession.set(row.sessionId, list);
    } else {
      orphanMedia.push(row);
    }
  }

  const items: GalleryPhotoItem[] = [];

  for (const s of sessions) {
    const rows = mediaBySession.get(s.id) ?? [];
    const results = rows.filter(
      (r) => r.mediaType === "result" || r.mediaType === "photo"
    );
    const originals = rows.filter((r) => r.mediaType === "original");

    const primaryResult = results[0] ?? originals[0];
    if (!primaryResult) continue;

    const createdAtIso = primaryResult.createdAt.toISOString();
    items.push({
      id: s.id,
      sessionId: s.id,
      sessionCode: s.sessionCode,
      title:
        primaryResult.conceptTitle ||
        s.aiModelUsed ||
        "AI BOOTH PHOTO",
      conceptId: s.conceptId,
      createdAt: createdAtIso,
      timestamp: formatRelativeTimestamp(createdAtIso),
      aiImage: primaryResult.fileUrl,
      originalImage: originals[0]?.fileUrl ?? null,
      regenVariants:
        results.length > 0
          ? results.map((r) => r.fileUrl)
          : [primaryResult.fileUrl],
    });
  }

  for (const row of orphanMedia) {
    const createdAtIso = row.createdAt.toISOString();
    items.push({
      id: row.id,
      sessionId: row.id,
      sessionCode: row.id.slice(0, 8).toUpperCase(),
      title: row.conceptTitle || "BOOTH PHOTO",
      conceptId: null,
      createdAt: createdAtIso,
      timestamp: formatRelativeTimestamp(createdAtIso),
      aiImage: row.fileUrl,
      originalImage: null,
      regenVariants: [row.fileUrl],
    });
  }

  items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return items.map((item, idx) => ({
    ...item,
    featured: idx === 0,
  }));
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ kode: string }> }
) {
  try {
    const { kode } = await context.params;
    const auth = await authorizeEventAccess(kode, "read");
    if (!auth.ok) {
      return NextResponse.json<EventGalleryApiResponse>(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const [sessions, mediaRows] = await Promise.all([
      db
        .select()
        .from(boothSessions)
        .where(eq(boothSessions.eventId, auth.event.id))
        .orderBy(desc(boothSessions.createdAt)),
      db
        .select()
        .from(boothMedia)
        .where(eq(boothMedia.eventId, auth.event.id))
        .orderBy(desc(boothMedia.createdAt)),
    ]);

    const items = buildGalleryItems(sessions, mediaRows);

    return NextResponse.json<EventGalleryApiResponse>({
      ok: true,
      items,
    });
  } catch (error) {
    console.error("GET /api/events/[kode]/gallery error:", error);
    return NextResponse.json<EventGalleryApiResponse>(
      { ok: false, error: "Gagal memuat galeri foto event." },
      { status: 500 }
    );
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ kode: string }> }
) {
  try {
    const { kode } = await context.params;
    const auth = await authorizeEventAccess(kode, "read");
    if (!auth.ok) {
      return NextResponse.json<EventGalleryApiResponse>(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      action?: unknown;
      result?: { mimeType?: unknown; sizeBytes?: unknown } | null;
      original?: { mimeType?: unknown; sizeBytes?: unknown } | null;
      sessionId?: unknown;
      conceptId?: unknown;
      conceptTitle?: unknown;
      aiModelUsed?: unknown;
      renderDurationMs?: unknown;
      resultImage?: unknown;
      originalImage?: unknown;
      resultObjectKey?: unknown;
      originalObjectKey?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json<EventGalleryApiResponse>(
        { ok: false, error: "Payload JSON tidak valid." },
        { status: 400 }
      );
    }

    if (body.action === "presign") {
      const resultSpec = body.result;
      if (!resultSpec || typeof resultSpec !== "object") {
        return NextResponse.json<EventGalleryApiResponse>(
          { ok: false, error: "Metadata foto hasil wajib diisi untuk presign." },
          { status: 400 }
        );
      }

      const resultMime =
        typeof resultSpec.mimeType === "string"
          ? resultSpec.mimeType.trim().toLowerCase()
          : "";
      const resultSize = Number(resultSpec.sizeBytes);
      if (!resultMime || !Number.isFinite(resultSize) || resultSize <= 0) {
        return NextResponse.json<EventGalleryApiResponse>(
          { ok: false, error: "Tipe dan ukuran foto hasil tidak valid." },
          { status: 400 }
        );
      }

      let presignedResult;
      try {
        presignedResult = await createPresignedEventMediaUpload({
          eventCode: auth.event.code,
          mimeType: resultMime,
          sizeBytes: resultSize,
          expectedKind: "image",
          prefix: "photo",
          maxImageBytes: MAX_BOOTH_IMAGE_BYTES,
        });
      } catch (err) {
        if (err instanceof StorageConfigError) throw err;
        return NextResponse.json<EventGalleryApiResponse>(
          {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : "Metadata foto hasil tidak valid.",
          },
          { status: 400 }
        );
      }

      let presignedOriginal;
      if (body.original && typeof body.original === "object") {
        const origMime =
          typeof body.original.mimeType === "string"
            ? body.original.mimeType.trim().toLowerCase()
            : "";
        const origSize = Number(body.original.sizeBytes);
        if (origMime && Number.isFinite(origSize) && origSize > 0) {
          try {
            presignedOriginal = await createPresignedEventMediaUpload({
              eventCode: auth.event.code,
              mimeType: origMime,
              sizeBytes: origSize,
              expectedKind: "image",
              prefix: "original",
              maxImageBytes: MAX_BOOTH_IMAGE_BYTES,
            });
          } catch (err) {
            if (err instanceof StorageConfigError) throw err;
            console.warn("Skipping presign for original booth image:", err);
          }
        }
      }

      return NextResponse.json<EventGalleryApiResponse>({
        ok: true,
        presigned: {
          result: {
            uploadUrl: presignedResult.uploadUrl,
            publicUrl: presignedResult.publicUrl,
            objectKey: presignedResult.objectKey,
            fileName: presignedResult.fileName,
            mimeType: presignedResult.mimeType,
            expiresInSeconds: presignedResult.expiresInSeconds,
          },
          ...(presignedOriginal
            ? {
                original: {
                  uploadUrl: presignedOriginal.uploadUrl,
                  publicUrl: presignedOriginal.publicUrl,
                  objectKey: presignedOriginal.objectKey,
                  fileName: presignedOriginal.fileName,
                  mimeType: presignedOriginal.mimeType,
                  expiresInSeconds: presignedOriginal.expiresInSeconds,
                },
              }
            : {}),
        },
      });
    }

    const rawResultObjectKey =
      typeof body.resultObjectKey === "string" ? body.resultObjectKey.trim() : "";
    const rawResultImage =
      typeof body.resultImage === "string" ? body.resultImage.trim() : "";
    if (!rawResultObjectKey && !rawResultImage) {
      return NextResponse.json<EventGalleryApiResponse>(
        { ok: false, error: "Gambar hasil foto wajib diisi." },
        { status: 400 }
      );
    }

    const rawOriginalObjectKey =
      typeof body.originalObjectKey === "string"
        ? body.originalObjectKey.trim()
        : "";
    const rawOriginalImage =
      typeof body.originalImage === "string" ? body.originalImage.trim() : "";

    const conceptTitle =
      typeof body.conceptTitle === "string" && body.conceptTitle.trim()
        ? body.conceptTitle.trim().slice(0, 120)
        : "AI BOOTH PHOTO";

    const aiModelUsed =
      typeof body.aiModelUsed === "string" && body.aiModelUsed.trim()
        ? body.aiModelUsed.trim().slice(0, 120)
        : conceptTitle;

    const renderDurationMs =
      typeof body.renderDurationMs === "number" &&
      Number.isFinite(body.renderDurationMs) &&
      body.renderDurationMs >= 0
        ? Math.round(body.renderDurationMs)
        : null;

    const requestedSessionId =
      typeof body.sessionId === "string" && isValidUuid(body.sessionId.trim())
        ? body.sessionId.trim()
        : null;

    let existingSession: BoothSession | null = null;
    if (requestedSessionId) {
      const [found] = await db
        .select()
        .from(boothSessions)
        .where(
          and(
            eq(boothSessions.id, requestedSessionId),
            eq(boothSessions.eventId, auth.event.id)
          )
        )
        .limit(1);
      existingSession = found ?? null;
    }

    let resolvedConceptId: string | null = null;
    if (
      typeof body.conceptId === "string" &&
      isValidUuid(body.conceptId.trim())
    ) {
      const [conceptRow] = await db
        .select({ id: eventConcepts.id })
        .from(eventConcepts)
        .where(
          and(
            eq(eventConcepts.id, body.conceptId.trim()),
            eq(eventConcepts.eventId, auth.event.id)
          )
        )
        .limit(1);
      resolvedConceptId = conceptRow?.id ?? null;
    }

    const savedResult = rawResultObjectKey
      ? await verifyUploadedEventMediaInR2({
          eventCode: auth.event.code,
          objectKey: rawResultObjectKey,
          expectedKind: "image",
          expectedPrefix: "photo",
          maxImageBytes: MAX_BOOTH_IMAGE_BYTES,
        }).then((verified) => ({
          url: verified.url,
          storageKey: verified.objectKey,
          fileName: verified.fileName,
          mimeType: verified.mimeType,
          sizeBytes: verified.sizeBytes,
        }))
      : await persistBoothImageInput({
          eventCode: auth.event.code,
          rawImage: rawResultImage,
          prefix: "photo",
        });

    let savedOriginal: Awaited<ReturnType<typeof persistBoothImageInput>> | null =
      null;
    if (!existingSession && (rawOriginalObjectKey || rawOriginalImage)) {
      try {
        savedOriginal = rawOriginalObjectKey
          ? await verifyUploadedEventMediaInR2({
              eventCode: auth.event.code,
              objectKey: rawOriginalObjectKey,
              expectedKind: "image",
              expectedPrefix: "original",
              maxImageBytes: MAX_BOOTH_IMAGE_BYTES,
            }).then((verified) => ({
              url: verified.url,
              storageKey: verified.objectKey,
              fileName: verified.fileName,
              mimeType: verified.mimeType,
              sizeBytes: verified.sizeBytes,
            }))
          : await persistBoothImageInput({
              eventCode: auth.event.code,
              rawImage: rawOriginalImage,
              prefix: "original",
            });
      } catch (origErr) {
        console.warn("Failed to persist original booth image:", origErr);
      }
    }

    const savedData = await db.transaction(async (tx) => {
      let targetSession = existingSession;

      if (!targetSession) {
        let insertedSession: BoothSession | null = null;
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const codeCandidate = generateSessionCode(auth.event.code);
          try {
            const [created] = await tx
              .insert(boothSessions)
              .values({
                eventId: auth.event.id,
                conceptId: resolvedConceptId,
                sessionCode: codeCandidate,
                aiModelUsed,
                status: "completed",
                renderDurationMs,
              })
              .returning();
            if (created) {
              insertedSession = created;
              break;
            }
          } catch {
            // Retry on rare sessionCode collision
          }
        }
        if (!insertedSession) {
          throw new Error("Gagal membuat record sesi photobooth.");
        }
        targetSession = insertedSession;
      }

      await tx.insert(boothMedia).values({
        eventId: auth.event.id,
        sessionId: targetSession.id,
        fileName: savedResult.fileName,
        mediaType: "result",
        conceptTitle,
        storageKey: savedResult.storageKey,
        fileUrl: savedResult.url,
        mimeType: savedResult.mimeType,
        sizeBytes: savedResult.sizeBytes,
      });

      if (savedOriginal) {
        await tx.insert(boothMedia).values({
          eventId: auth.event.id,
          sessionId: targetSession.id,
          fileName: savedOriginal.fileName,
          mediaType: "original",
          conceptTitle,
          storageKey: savedOriginal.storageKey,
          fileUrl: savedOriginal.url,
          mimeType: savedOriginal.mimeType,
          sizeBytes: savedOriginal.sizeBytes,
        });
      }

      await tx.insert(activityLogs).values({
        userId: isValidUuid(auth.session.sub) ? auth.session.sub : null,
        eventId: auth.event.id,
        actorName: auth.session.name,
        action: existingSession ? "REGENERATE_BOOTH_PHOTO" : "SAVE_BOOTH_PHOTO",
        tokensDelta: 0,
        status: "success",
        metadata: {
          code: auth.event.code,
          sessionCode: targetSession.sessionCode,
          conceptTitle,
          resultUrl: savedResult.url,
        },
      });

      const sessionMedia = await tx
        .select()
        .from(boothMedia)
        .where(eq(boothMedia.sessionId, targetSession.id))
        .orderBy(desc(boothMedia.createdAt));

      return { targetSession, sessionMedia };
    });

    const [builtItem] = buildGalleryItems(
      [savedData.targetSession],
      savedData.sessionMedia
    );

    return NextResponse.json<EventGalleryApiResponse>(
      {
        ok: true,
        item: builtItem,
      },
      { status: existingSession ? 200 : 201 }
    );
  } catch (error) {
    if (
      error instanceof StorageConfigError ||
      error instanceof StorageReadOnlyError
    ) {
      return NextResponse.json<EventGalleryApiResponse>(
        { ok: false, error: error.message },
        { status: 503 }
      );
    }
    console.error("POST /api/events/[kode]/gallery error:", error);
    return NextResponse.json<EventGalleryApiResponse>(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Gagal menyimpan hasil foto ke database.",
      },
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
    const auth = await authorizeEventAccess(kode, "read");
    if (!auth.ok) {
      return NextResponse.json<EventGalleryApiResponse>(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const canDelete =
      auth.session.role === "admin" ||
      auth.event.ownerId === auth.session.sub ||
      (auth.session.role === "event_guest" &&
        auth.session.eventCode?.trim().toUpperCase() ===
          auth.event.code.toUpperCase());

    if (!canDelete) {
      return NextResponse.json<EventGalleryApiResponse>(
        { ok: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    const reqUrl = new URL(req.url);
    const body = (await req.json().catch(() => null)) as {
      sessionId?: unknown;
    } | null;
    const sessionId =
      typeof body?.sessionId === "string"
        ? body.sessionId.trim()
        : (reqUrl.searchParams.get("sessionId") ?? "").trim();

    if (!isValidUuid(sessionId)) {
      return NextResponse.json<EventGalleryApiResponse>(
        { ok: false, error: "ID sesi foto tidak valid." },
        { status: 400 }
      );
    }

    const [targetSession] = await db
      .select()
      .from(boothSessions)
      .where(
        and(
          eq(boothSessions.id, sessionId),
          eq(boothSessions.eventId, auth.event.id)
        )
      )
      .limit(1);

    let mediaList = targetSession
      ? await db
          .select()
          .from(boothMedia)
          .where(
            and(
              eq(boothMedia.eventId, auth.event.id),
              eq(boothMedia.sessionId, targetSession.id)
            )
          )
      : [];

    let isOrphanMedia = false;
    if (!targetSession && mediaList.length === 0) {
      const orphanRows = await db
        .select()
        .from(boothMedia)
        .where(
          and(
            eq(boothMedia.id, sessionId),
            eq(boothMedia.eventId, auth.event.id)
          )
        );
      if (orphanRows.length > 0) {
        mediaList = orphanRows;
        isOrphanMedia = true;
      }
    }

    if (!targetSession && mediaList.length === 0) {
      return NextResponse.json<EventGalleryApiResponse>(
        { ok: false, error: "Foto tidak ditemukan di galeri event ini." },
        { status: 404 }
      );
    }

    for (const item of mediaList) {
      if (!item.storageKey.startsWith("external:")) {
        await deleteEventMediaByKeyOrUrl({
          eventCode: auth.event.code,
          storageKey: item.storageKey,
          fileUrl: item.fileUrl,
        });
      }
    }

    await db.transaction(async (tx) => {
      if (targetSession) {
        await tx
          .delete(boothSessions)
          .where(
            and(
              eq(boothSessions.id, targetSession.id),
              eq(boothSessions.eventId, auth.event.id)
            )
          );
      } else if (isOrphanMedia) {
        await tx
          .delete(boothMedia)
          .where(
            and(
              eq(boothMedia.id, sessionId),
              eq(boothMedia.eventId, auth.event.id)
            )
          );
      }

      await tx.insert(activityLogs).values({
        userId: isValidUuid(auth.session.sub) ? auth.session.sub : null,
        eventId: auth.event.id,
        actorName: auth.session.name,
        action: "DELETE_BOOTH_PHOTO",
        tokensDelta: 0,
        status: "success",
        metadata: {
          code: auth.event.code,
          sessionId,
          sessionCode: targetSession?.sessionCode ?? null,
          deletedMediaCount: mediaList.length,
        },
      });
    });

    return NextResponse.json<EventGalleryApiResponse>({ ok: true });
  } catch (error) {
    if (error instanceof StorageConfigError) {
      return NextResponse.json<EventGalleryApiResponse>(
        { ok: false, error: error.message },
        { status: 503 }
      );
    }
    console.error("DELETE /api/events/[kode]/gallery error:", error);
    return NextResponse.json<EventGalleryApiResponse>(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Gagal menghapus foto dari galeri.",
      },
      { status: 500 }
    );
  }
}
