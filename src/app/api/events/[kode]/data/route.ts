import crypto from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  activityLogs,
  boothMedia,
  boothSessions,
  eventConcepts,
  events,
  eventSettings,
} from "@/db/schema";
import {
  buildEventDataSummary,
  type EventDataApiResponse,
} from "@/lib/data-maintenance-helpers";
import { authorizeEventAccess, isValidUuid } from "@/lib/event-api-auth";
import {
  type DriveShareConfig,
  normalizeDriveShareConfig,
  normalizeGuestDownloadConfig,
} from "@/lib/event-settings-types";
import {
  deleteEventMediaByKeyOrUrl,
  isManagedEventMedia,
  readEventMediaByKeyOrUrl,
  StorageConfigError,
} from "@/lib/media-storage";

export async function GET(
  req: Request,
  context: { params: Promise<{ kode: string }> }
) {
  try {
    const { kode } = await context.params;
    const auth = await authorizeEventAccess(kode, "write");
    if (!auth.ok) {
      return NextResponse.json<EventDataApiResponse>(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const reqUrl = new URL(req.url);
    const proxyMediaId = (reqUrl.searchParams.get("proxyMediaId") ?? "").trim();

    if (proxyMediaId) {
      if (!isValidUuid(proxyMediaId)) {
        return NextResponse.json(
          { ok: false, error: "ID media tidak valid." },
          { status: 400 }
        );
      }

      const [mediaRow] = await db
        .select()
        .from(boothMedia)
        .where(
          and(
            eq(boothMedia.id, proxyMediaId),
            eq(boothMedia.eventId, auth.event.id)
          )
        )
        .limit(1);

      if (!mediaRow) {
        return NextResponse.json(
          { ok: false, error: "File media tidak ditemukan." },
          { status: 404 }
        );
      }

      const { buffer, contentType } = await readEventMediaByKeyOrUrl({
        eventCode: auth.event.code,
        storageKey: mediaRow.storageKey,
        fileUrl: mediaRow.fileUrl,
      });

      return new NextResponse(Buffer.from(buffer), {
        status: 200,
        headers: {
          "Content-Type": contentType || mediaRow.mimeType || "application/octet-stream",
          "Cache-Control": "private, max-age=3600",
        },
      });
    }

    const [sessions, mediaRows, conceptRows, settingsRows] = await Promise.all([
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
      db
        .select({ title: eventConcepts.title })
        .from(eventConcepts)
        .where(eq(eventConcepts.eventId, auth.event.id))
        .orderBy(asc(eventConcepts.sortOrder)),
      db
        .select()
        .from(eventSettings)
        .where(eq(eventSettings.eventId, auth.event.id))
        .limit(1),
    ]);

    const guestDownloadConfig = normalizeGuestDownloadConfig(
      settingsRows[0]?.guestDownloadConfig
    );
    const driveShare = normalizeDriveShareConfig(guestDownloadConfig.driveShare);

    const summary = buildEventDataSummary({
      sessions,
      mediaRows,
      conceptTitles: conceptRows.map((c) => c.title),
    });

    return NextResponse.json<EventDataApiResponse>({
      ok: true,
      event: {
        id: auth.event.id,
        code: auth.event.code,
        title: auth.event.title,
        isPublic: auth.event.isPublic,
        shareToken: auth.event.remoteToken,
      },
      files: summary.files,
      sessions: summary.sessions,
      concepts: summary.concepts,
      driveShare,
      stats: summary.stats,
    });
  } catch (error) {
    console.error("GET /api/events/[kode]/data error:", error);
    return NextResponse.json<EventDataApiResponse>(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Gagal memuat data dan file event.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ kode: string }> }
) {
  try {
    const { kode } = await context.params;
    const auth = await authorizeEventAccess(kode, "write");
    if (!auth.ok) {
      return NextResponse.json(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      driveShare?: Partial<DriveShareConfig>;
      regenerateShareToken?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, error: "Payload JSON tidak valid." },
        { status: 400 }
      );
    }

    const regenerateShareToken = body.regenerateShareToken === true;
    const hasDriveShareUpdate =
      body.driveShare !== undefined &&
      body.driveShare !== null &&
      typeof body.driveShare === "object" &&
      !Array.isArray(body.driveShare);

    if (!regenerateShareToken && !hasDriveShareUpdate) {
      return NextResponse.json(
        { ok: false, error: "Tidak ada perubahan yang diberikan." },
        { status: 400 }
      );
    }

    const result = await db.transaction(async (tx) => {
      let nextShareToken = auth.event.remoteToken;
      if (regenerateShareToken) {
        const freshToken = crypto.randomUUID();
        const [updatedEvent] = await tx
          .update(events)
          .set({
            remoteToken: freshToken,
            updatedAt: new Date(),
          })
          .where(eq(events.id, auth.event.id))
          .returning({ remoteToken: events.remoteToken });
        if (updatedEvent?.remoteToken) {
          nextShareToken = updatedEvent.remoteToken;
        }
      }

      const [existingSettings] = await tx
        .select()
        .from(eventSettings)
        .where(eq(eventSettings.eventId, auth.event.id))
        .limit(1);

      const currentGuestConfig = normalizeGuestDownloadConfig(
        existingSettings?.guestDownloadConfig
      );
      const currentDriveShare = normalizeDriveShareConfig(
        currentGuestConfig.driveShare
      );

      const nextDriveShare = hasDriveShareUpdate
        ? normalizeDriveShareConfig({
            ...currentDriveShare,
            ...body.driveShare,
          })
        : currentDriveShare;

      if (hasDriveShareUpdate) {
        const nextGuestConfig = {
          ...currentGuestConfig,
          driveShare: nextDriveShare,
        };
        await tx
          .insert(eventSettings)
          .values({
            eventId: auth.event.id,
            guestDownloadConfig: nextGuestConfig as unknown as Record<
              string,
              unknown
            >,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: eventSettings.eventId,
            set: {
              guestDownloadConfig: nextGuestConfig as unknown as Record<
                string,
                unknown
              >,
              updatedAt: new Date(),
            },
          });
      }

      await tx.insert(activityLogs).values({
        userId: auth.session.sub,
        eventId: auth.event.id,
        actorName: auth.session.name,
        action: regenerateShareToken
          ? "REGENERATE_DRIVE_SHARE_TOKEN"
          : "UPDATE_DRIVE_SHARE_SETTINGS",
        tokensDelta: 0,
        status: "success",
        metadata: {
          code: auth.event.code,
          driveShare: nextDriveShare,
        },
      });

      return {
        driveShare: nextDriveShare,
        shareToken: nextShareToken,
      };
    });

    return NextResponse.json({
      ok: true,
      driveShare: result.driveShare,
      shareToken: result.shareToken,
    });
  } catch (error) {
    console.error("PATCH /api/events/[kode]/data error:", error);
    return NextResponse.json(
      { ok: false, error: "Gagal menyimpan pengaturan Drive Share." },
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
    const auth = await authorizeEventAccess(kode, "write");
    if (!auth.ok) {
      return NextResponse.json(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const reqUrl = new URL(req.url);
    const body = (await req.json().catch(() => null)) as {
      mode?: unknown;
      mediaId?: unknown;
    } | null;

    const mode =
      typeof body?.mode === "string"
        ? body.mode.trim()
        : (reqUrl.searchParams.get("mode") ?? "").trim();

    if (mode === "clear-all") {
      const allMedia = await db
        .select()
        .from(boothMedia)
        .where(eq(boothMedia.eventId, auth.event.id));

      for (const item of allMedia) {
        if (
          isManagedEventMedia({
            eventCode: auth.event.code,
            storageKey: item.storageKey,
            fileUrl: item.fileUrl,
          })
        ) {
          await deleteEventMediaByKeyOrUrl({
            eventCode: auth.event.code,
            storageKey: item.storageKey,
            fileUrl: item.fileUrl,
          });
        }
      }

      const deletedCounts = await db.transaction(async (tx) => {
        const deletedMedia = await tx
          .delete(boothMedia)
          .where(eq(boothMedia.eventId, auth.event.id))
          .returning({ id: boothMedia.id });

        const deletedSessions = await tx
          .delete(boothSessions)
          .where(eq(boothSessions.eventId, auth.event.id))
          .returning({ id: boothSessions.id });

        await tx.insert(activityLogs).values({
          userId: auth.session.sub,
          eventId: auth.event.id,
          actorName: auth.session.name,
          action: "CLEAR_EVENT_DATA",
          tokensDelta: 0,
          status: "success",
          metadata: {
            code: auth.event.code,
            deletedMediaCount: deletedMedia.length,
            deletedSessionsCount: deletedSessions.length,
          },
        });

        return {
          deletedMediaCount: deletedMedia.length,
          deletedSessionsCount: deletedSessions.length,
        };
      });

      return NextResponse.json({
        ok: true,
        ...deletedCounts,
      });
    }

    const mediaId =
      typeof body?.mediaId === "string"
        ? body.mediaId.trim()
        : (reqUrl.searchParams.get("mediaId") ?? "").trim();

    if (!isValidUuid(mediaId)) {
      return NextResponse.json(
        { ok: false, error: "ID file media tidak valid." },
        { status: 400 }
      );
    }

    const [target] = await db
      .select()
      .from(boothMedia)
      .where(
        and(
          eq(boothMedia.id, mediaId),
          eq(boothMedia.eventId, auth.event.id)
        )
      )
      .limit(1);

    if (!target) {
      return NextResponse.json(
        { ok: false, error: "File media tidak ditemukan di event ini." },
        { status: 404 }
      );
    }

    if (
      isManagedEventMedia({
        eventCode: auth.event.code,
        storageKey: target.storageKey,
        fileUrl: target.fileUrl,
      })
    ) {
      await deleteEventMediaByKeyOrUrl({
        eventCode: auth.event.code,
        storageKey: target.storageKey,
        fileUrl: target.fileUrl,
      });
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(boothMedia)
        .where(
          and(
            eq(boothMedia.id, target.id),
            eq(boothMedia.eventId, auth.event.id)
          )
        );

      if (target.sessionId) {
        const remainingMedia = await tx
          .select({ id: boothMedia.id })
          .from(boothMedia)
          .where(
            and(
              eq(boothMedia.sessionId, target.sessionId),
              eq(boothMedia.eventId, auth.event.id)
            )
          )
          .limit(1);

        if (remainingMedia.length === 0) {
          const [sessionRow] = await tx
            .select({
              id: boothSessions.id,
              guestName: boothSessions.guestName,
              guestContact: boothSessions.guestContact,
              guestEmail: boothSessions.guestEmail,
            })
            .from(boothSessions)
            .where(
              and(
                eq(boothSessions.id, target.sessionId),
                eq(boothSessions.eventId, auth.event.id)
              )
            )
            .limit(1);

          const hasGuestLead = Boolean(
            sessionRow?.guestName?.trim() ||
              sessionRow?.guestContact?.trim() ||
              sessionRow?.guestEmail?.trim()
          );

          if (sessionRow && !hasGuestLead) {
            await tx
              .delete(boothSessions)
              .where(
                and(
                  eq(boothSessions.id, sessionRow.id),
                  eq(boothSessions.eventId, auth.event.id)
                )
              );
          }
        }
      }

      await tx.insert(activityLogs).values({
        userId: auth.session.sub,
        eventId: auth.event.id,
        actorName: auth.session.name,
        action: "DELETE_BOOTH_MEDIA",
        tokensDelta: 0,
        status: "success",
        metadata: {
          code: auth.event.code,
          mediaId: target.id,
          fileName: target.fileName,
          mediaType: target.mediaType,
        },
      });
    });

    return NextResponse.json({
      ok: true,
      deletedMediaId: target.id,
    });
  } catch (error) {
    if (error instanceof StorageConfigError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: 503 }
      );
    }
    console.error("DELETE /api/events/[kode]/data error:", error);
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Gagal menghapus data event.",
      },
      { status: 500 }
    );
  }
}
