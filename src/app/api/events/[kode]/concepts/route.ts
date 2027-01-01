import { and, asc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { activityLogs, eventConcepts, type EventConcept } from "@/db/schema";
import { authorizeEventAccess, isValidUuid } from "@/lib/event-api-auth";
import type {
  EventConceptRecord,
  EventConceptsApiResponse,
} from "@/lib/event-settings-types";

function serializeConcept(row: EventConcept): EventConceptRecord {
  return {
    id: row.id,
    eventId: row.eventId,
    title: row.title,
    subtitle: row.subtitle,
    conceptType: row.conceptType,
    thumbnailUrl: row.thumbnailUrl,
    referenceImageUrl: row.referenceImageUrl,
    prompt: row.prompt,
    modelOverride: row.modelOverride,
    styleFilter: row.styleFilter,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
  };
}

function isAllowedConceptImageUrl(value: string): boolean {
  if (!value) return false;
  if (value.startsWith("/uploads/events/") && !value.includes("..")) {
    return true;
  }
  if (
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(value) &&
    value.length <= 3_000_000
  ) {
    return true;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ kode: string }> }
) {
  try {
    const { kode } = await context.params;
    const auth = await authorizeEventAccess(kode, "read");
    if (!auth.ok) {
      return NextResponse.json<EventConceptsApiResponse>(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const rows = await db
      .select()
      .from(eventConcepts)
      .where(eq(eventConcepts.eventId, auth.event.id))
      .orderBy(asc(eventConcepts.sortOrder), asc(eventConcepts.createdAt));

    return NextResponse.json<EventConceptsApiResponse>({
      ok: true,
      hasSavedConcepts: rows.length > 0,
      concepts: rows.map(serializeConcept),
    });
  } catch (error) {
    console.error("GET /api/events/[kode]/concepts error:", error);
    return NextResponse.json<EventConceptsApiResponse>(
      { ok: false, error: "Gagal memuat daftar konsep event." },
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
    const auth = await authorizeEventAccess(kode, "write");
    if (!auth.ok) {
      return NextResponse.json<EventConceptsApiResponse>(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json<EventConceptsApiResponse>(
        { ok: false, error: "Payload JSON tidak valid." },
        { status: 400 }
      );
    }

    // Batch replace/sync support when `concepts` array is sent (e.g. navbar Save)
    if (Array.isArray(body.concepts)) {
      const sanitized: Array<{
        id?: string;
        title: string;
        subtitle: string | null;
        conceptType: string;
        thumbnailUrl: string;
        referenceImageUrl: string | null;
        prompt: string;
        modelOverride: string;
        styleFilter: string | null;
        isActive: boolean;
        sortOrder: number;
      }> = [];

      for (let i = 0; i < body.concepts.length; i += 1) {
        const entry = body.concepts[i];
        if (!entry || typeof entry !== "object") continue;
        const item = entry as Record<string, unknown>;
        const title =
          typeof item.title === "string" && item.title.trim()
            ? item.title.trim().slice(0, 120)
            : "";
        const thumbnailUrl =
          typeof item.thumbnailUrl === "string" ? item.thumbnailUrl.trim() : "";
        if (!title || !isAllowedConceptImageUrl(thumbnailUrl)) continue;

        const referenceImageUrl =
          typeof item.referenceImageUrl === "string" &&
          item.referenceImageUrl.trim() &&
          isAllowedConceptImageUrl(item.referenceImageUrl.trim())
            ? item.referenceImageUrl.trim()
            : null;

        sanitized.push({
          ...(typeof item.id === "string" && isValidUuid(item.id)
            ? { id: item.id }
            : {}),
          title,
          subtitle:
            typeof item.subtitle === "string" && item.subtitle.trim()
              ? item.subtitle.trim().slice(0, 120)
              : null,
          conceptType:
            typeof item.conceptType === "string" && item.conceptType.trim()
              ? item.conceptType.trim().slice(0, 60)
              : "CUSTOM CONCEPT",
          thumbnailUrl,
          referenceImageUrl,
          prompt:
            typeof item.prompt === "string" ? item.prompt.trim().slice(0, 6000) : "",
          modelOverride:
            typeof item.modelOverride === "string" && item.modelOverride.trim()
              ? item.modelOverride.trim().slice(0, 60)
              : "default",
          styleFilter:
            typeof item.styleFilter === "string" && item.styleFilter.trim()
              ? item.styleFilter.trim().slice(0, 200)
              : null,
          isActive: typeof item.isActive === "boolean" ? item.isActive : true,
          sortOrder: i,
        });
      }

      const savedRows = await db.transaction(async (tx) => {
        await tx
          .delete(eventConcepts)
          .where(eq(eventConcepts.eventId, auth.event.id));

        if (sanitized.length === 0) {
          return [];
        }

        const inserted = await tx
          .insert(eventConcepts)
          .values(
            sanitized.map((c) => ({
              ...(c.id ? { id: c.id } : {}),
              eventId: auth.event.id,
              title: c.title,
              subtitle: c.subtitle,
              conceptType: c.conceptType,
              thumbnailUrl: c.thumbnailUrl,
              referenceImageUrl: c.referenceImageUrl,
              prompt: c.prompt,
              modelOverride: c.modelOverride,
              styleFilter: c.styleFilter,
              isActive: c.isActive,
              sortOrder: c.sortOrder,
            }))
          )
          .returning();

        await tx.insert(activityLogs).values({
          userId: auth.session.sub,
          eventId: auth.event.id,
          actorName: auth.session.name,
          action: "SYNC_EVENT_CONCEPTS",
          tokensDelta: 0,
          status: "success",
          metadata: {
            code: auth.event.code,
            count: inserted.length,
          },
        });

        return inserted;
      });

      return NextResponse.json<EventConceptsApiResponse>({
        ok: true,
        hasSavedConcepts: savedRows.length > 0,
        concepts: savedRows.map(serializeConcept),
      });
    }

    const title =
      typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
    const thumbnailUrl =
      typeof body.thumbnailUrl === "string" ? body.thumbnailUrl.trim() : "";

    if (!title) {
      return NextResponse.json<EventConceptsApiResponse>(
        { ok: false, error: "Nama konsep wajib diisi." },
        { status: 400 }
      );
    }

    if (!isAllowedConceptImageUrl(thumbnailUrl)) {
      return NextResponse.json<EventConceptsApiResponse>(
        { ok: false, error: "URL gambar thumbnail konsep tidak valid." },
        { status: 400 }
      );
    }

    const referenceImageUrl =
      typeof body.referenceImageUrl === "string" &&
      body.referenceImageUrl.trim() &&
      isAllowedConceptImageUrl(body.referenceImageUrl.trim())
        ? body.referenceImageUrl.trim()
        : null;

    const hasExplicitSortOrder =
      typeof body.sortOrder === "number" && Number.isFinite(body.sortOrder);

    const [created] = await db.transaction(async (tx) => {
      if (!hasExplicitSortOrder) {
        await tx
          .update(eventConcepts)
          .set({ sortOrder: sql`${eventConcepts.sortOrder} + 1` })
          .where(eq(eventConcepts.eventId, auth.event.id));
      }

      return tx
        .insert(eventConcepts)
        .values({
          eventId: auth.event.id,
          title,
          subtitle:
            typeof body.subtitle === "string" && body.subtitle.trim()
              ? body.subtitle.trim().slice(0, 120)
              : null,
          conceptType:
            typeof body.conceptType === "string" && body.conceptType.trim()
              ? body.conceptType.trim().slice(0, 60)
              : "CUSTOM CONCEPT",
          thumbnailUrl,
          referenceImageUrl,
          prompt:
            typeof body.prompt === "string" ? body.prompt.trim().slice(0, 6000) : "",
          modelOverride:
            typeof body.modelOverride === "string" && body.modelOverride.trim()
              ? body.modelOverride.trim().slice(0, 60)
              : "default",
          styleFilter:
            typeof body.styleFilter === "string" && body.styleFilter.trim()
              ? body.styleFilter.trim().slice(0, 200)
              : null,
          isActive: typeof body.isActive === "boolean" ? body.isActive : true,
          sortOrder: hasExplicitSortOrder
            ? Math.round(body.sortOrder as number)
            : 0,
        })
        .returning();
    });

    return NextResponse.json<EventConceptsApiResponse>({
      ok: true,
      hasSavedConcepts: true,
      concept: serializeConcept(created),
    });
  } catch (error) {
    console.error("POST /api/events/[kode]/concepts error:", error);
    return NextResponse.json<EventConceptsApiResponse>(
      { ok: false, error: "Gagal menyimpan konsep event." },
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
      return NextResponse.json<EventConceptsApiResponse>(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json<EventConceptsApiResponse>(
        { ok: false, error: "Payload JSON tidak valid." },
        { status: 400 }
      );
    }

    const conceptId = typeof body.id === "string" ? body.id.trim() : "";
    if (!isValidUuid(conceptId)) {
      return NextResponse.json<EventConceptsApiResponse>(
        { ok: false, error: "ID konsep tidak valid." },
        { status: 400 }
      );
    }

    const updates: Partial<{
      title: string;
      subtitle: string | null;
      conceptType: string;
      thumbnailUrl: string;
      referenceImageUrl: string | null;
      prompt: string;
      modelOverride: string;
      styleFilter: string | null;
      isActive: boolean;
      sortOrder: number;
    }> = {};

    if (typeof body.title === "string" && body.title.trim()) {
      updates.title = body.title.trim().slice(0, 120);
    }
    if (body.subtitle !== undefined) {
      updates.subtitle =
        typeof body.subtitle === "string" && body.subtitle.trim()
          ? body.subtitle.trim().slice(0, 120)
          : null;
    }
    if (typeof body.conceptType === "string" && body.conceptType.trim()) {
      updates.conceptType = body.conceptType.trim().slice(0, 60);
    }
    if (typeof body.thumbnailUrl === "string") {
      const url = body.thumbnailUrl.trim();
      if (!isAllowedConceptImageUrl(url)) {
        return NextResponse.json<EventConceptsApiResponse>(
          { ok: false, error: "URL thumbnail konsep tidak valid." },
          { status: 400 }
        );
      }
      updates.thumbnailUrl = url;
    }
    if (body.referenceImageUrl !== undefined) {
      if (body.referenceImageUrl === null || body.referenceImageUrl === "") {
        updates.referenceImageUrl = null;
      } else if (
        typeof body.referenceImageUrl === "string" &&
        isAllowedConceptImageUrl(body.referenceImageUrl.trim())
      ) {
        updates.referenceImageUrl = body.referenceImageUrl.trim();
      }
    }
    if (typeof body.prompt === "string") {
      updates.prompt = body.prompt.trim().slice(0, 6000);
    }
    if (typeof body.modelOverride === "string" && body.modelOverride.trim()) {
      updates.modelOverride = body.modelOverride.trim().slice(0, 60);
    }
    if (body.styleFilter !== undefined) {
      updates.styleFilter =
        typeof body.styleFilter === "string" && body.styleFilter.trim()
          ? body.styleFilter.trim().slice(0, 200)
          : null;
    }
    if (typeof body.isActive === "boolean") {
      updates.isActive = body.isActive;
    }
    if (typeof body.sortOrder === "number" && Number.isFinite(body.sortOrder)) {
      updates.sortOrder = Math.round(body.sortOrder);
    }

    const [updated] = await db
      .update(eventConcepts)
      .set(updates)
      .where(
        and(
          eq(eventConcepts.id, conceptId),
          eq(eventConcepts.eventId, auth.event.id)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json<EventConceptsApiResponse>(
        { ok: false, error: "Konsep tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json<EventConceptsApiResponse>({
      ok: true,
      concept: serializeConcept(updated),
    });
  } catch (error) {
    console.error("PATCH /api/events/[kode]/concepts error:", error);
    return NextResponse.json<EventConceptsApiResponse>(
      { ok: false, error: "Gagal memperbarui konsep event." },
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
      return NextResponse.json<EventConceptsApiResponse>(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const reqUrl = new URL(req.url);
    const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
    const conceptId =
      typeof body?.id === "string"
        ? body.id.trim()
        : (reqUrl.searchParams.get("id") ?? "").trim();

    if (!isValidUuid(conceptId)) {
      return NextResponse.json<EventConceptsApiResponse>(
        { ok: false, error: "ID konsep tidak valid." },
        { status: 400 }
      );
    }

    const [deleted] = await db
      .delete(eventConcepts)
      .where(
        and(
          eq(eventConcepts.id, conceptId),
          eq(eventConcepts.eventId, auth.event.id)
        )
      )
      .returning();

    if (!deleted) {
      return NextResponse.json<EventConceptsApiResponse>(
        { ok: false, error: "Konsep tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json<EventConceptsApiResponse>({
      ok: true,
      concept: serializeConcept(deleted),
    });
  } catch (error) {
    console.error("DELETE /api/events/[kode]/concepts error:", error);
    return NextResponse.json<EventConceptsApiResponse>(
      { ok: false, error: "Gagal menghapus konsep event." },
      { status: 500 }
    );
  }
}
