import { and, asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  boothMedia,
  boothSessions,
  eventConcepts,
  events,
  eventSettings,
} from "@/db/schema";
import {
  buildEventDataSummary,
  type DriveShareApiResponse,
  normalizeMediaCategory,
} from "@/lib/data-maintenance-helpers";
import { isValidUuid } from "@/lib/event-api-auth";
import {
  normalizeDriveShareConfig,
  normalizeGuestDownloadConfig,
} from "@/lib/event-settings-types";
import { readEventMediaByKeyOrUrl } from "@/lib/media-storage";

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const cleanToken = decodeURIComponent(token).trim();

    if (!isValidUuid(cleanToken)) {
      return NextResponse.json<DriveShareApiResponse>(
        { ok: false, error: "Link Drive tidak valid." },
        { status: 400 }
      );
    }

    const [event] = await db
      .select()
      .from(events)
      .where(eq(events.remoteToken, cleanToken))
      .limit(1);

    if (!event) {
      return NextResponse.json<DriveShareApiResponse>(
        { ok: false, error: "Link Drive event tidak ditemukan atau sudah kedaluwarsa." },
        { status: 404 }
      );
    }

    const [settingsRow] = await db
      .select()
      .from(eventSettings)
      .where(eq(eventSettings.eventId, event.id))
      .limit(1);

    const guestConfig = normalizeGuestDownloadConfig(
      settingsRow?.guestDownloadConfig
    );
    const driveShare = normalizeDriveShareConfig(guestConfig.driveShare);

    if (!driveShare.enabled) {
      return NextResponse.json<DriveShareApiResponse>(
        {
          ok: false,
          error: "Akses Drive publik untuk event ini sedang dinonaktifkan oleh penyelenggara.",
        },
        { status: 403 }
      );
    }

    const reqUrl = new URL(req.url);
    const proxyMediaId = (reqUrl.searchParams.get("proxyMediaId") ?? "").trim();

    if (proxyMediaId) {
      if (!isValidUuid(proxyMediaId)) {
        return NextResponse.json(
          { ok: false, error: "ID file media tidak valid." },
          { status: 400 }
        );
      }

      const [mediaRow] = await db
        .select()
        .from(boothMedia)
        .where(
          and(
            eq(boothMedia.id, proxyMediaId),
            eq(boothMedia.eventId, event.id)
          )
        )
        .limit(1);

      if (!mediaRow) {
        return NextResponse.json(
          { ok: false, error: "File media tidak ditemukan." },
          { status: 404 }
        );
      }

      if (
        !driveShare.showOriginalCaptures &&
        normalizeMediaCategory(mediaRow.mediaType) === "original"
      ) {
        return NextResponse.json(
          { ok: false, error: "Akses foto original dinonaktifkan." },
          { status: 403 }
        );
      }

      const { buffer, contentType } = await readEventMediaByKeyOrUrl({
        eventCode: event.code,
        storageKey: mediaRow.storageKey,
        fileUrl: mediaRow.fileUrl,
      });

      return new NextResponse(Buffer.from(buffer), {
        status: 200,
        headers: {
          "Content-Type": contentType || mediaRow.mimeType || "application/octet-stream",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }

    const [sessions, mediaRows, conceptRows] = await Promise.all([
      db
        .select()
        .from(boothSessions)
        .where(eq(boothSessions.eventId, event.id))
        .orderBy(desc(boothSessions.createdAt)),
      db
        .select()
        .from(boothMedia)
        .where(eq(boothMedia.eventId, event.id))
        .orderBy(desc(boothMedia.createdAt)),
      db
        .select({ title: eventConcepts.title })
        .from(eventConcepts)
        .where(eq(eventConcepts.eventId, event.id))
        .orderBy(asc(eventConcepts.sortOrder)),
    ]);

    const summary = buildEventDataSummary({
      sessions,
      mediaRows,
      conceptTitles: conceptRows.map((c) => c.title),
      includeOriginalCaptures: driveShare.showOriginalCaptures,
      hideGuestLeads: driveShare.hideGuestLeads,
    });

    return NextResponse.json<DriveShareApiResponse>({
      ok: true,
      event: {
        code: event.code,
        title: event.title,
        description: event.description,
      },
      driveShare,
      files: summary.files,
      sessions: summary.sessions,
      concepts: summary.concepts,
      stats: summary.stats,
    });
  } catch (error) {
    console.error("GET /api/drive/[token] error:", error);
    return NextResponse.json<DriveShareApiResponse>(
      { ok: false, error: "Gagal memuat Drive event." },
      { status: 500 }
    );
  }
}
