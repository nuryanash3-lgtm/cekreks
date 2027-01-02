import { asc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { activityLogs, masterConcepts } from "@/db/schema";
import {
  isValidUuid,
  requireAdminSession,
  resolveAdminActorId,
} from "@/lib/admin-api-auth";
import type { MasterConceptsApiResponse } from "@/lib/event-settings-types";
import {
  isAllowedMasterConceptImageUrl,
  sanitizeReferenceImages,
  serializeMasterConcept,
} from "@/lib/master-concepts";

export async function GET() {
  const auth = await requireAdminSession();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const rows = await db
      .select()
      .from(masterConcepts)
      .orderBy(asc(masterConcepts.sortOrder), asc(masterConcepts.createdAt));

    return NextResponse.json<MasterConceptsApiResponse>({
      ok: true,
      concepts: rows.map(serializeMasterConcept),
    });
  } catch (error) {
    console.error("GET /api/admin/concepts error:", error);
    return NextResponse.json<MasterConceptsApiResponse>(
      { ok: false, error: "Gagal memuat daftar master concept AI." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireAdminSession();
    if (auth.errorResponse) return auth.errorResponse;

    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json<MasterConceptsApiResponse>(
        { ok: false, error: "Payload JSON tidak valid." },
        { status: 400 }
      );
    }

    const actorUserId = await resolveAdminActorId(auth.session.sub);

    // Batch replace/sync support when `concepts` array is sent (Save button & drag reorder)
    if (Array.isArray(body.concepts)) {
      const sanitized: Array<{
        id?: string;
        title: string;
        subtitle: string;
        tag: string;
        thumbnailUrl: string;
        referenceImagesJson: string[];
        prompt: string;
        modelOverride: string;
        isActive: boolean;
        isPremium: boolean;
        sortOrder: number;
      }> = [];

      for (let i = 0; i < body.concepts.length; i += 1) {
        const entry = body.concepts[i];
        if (!entry || typeof entry !== "object") continue;
        const item = entry as Record<string, unknown>;
        const title =
          typeof item.title === "string" && item.title.trim()
            ? item.title.trim().toUpperCase().slice(0, 120)
            : "";
        const thumbnailUrl =
          typeof item.thumbnailUrl === "string" ? item.thumbnailUrl.trim() : "";
        if (!title || !isAllowedMasterConceptImageUrl(thumbnailUrl)) continue;

        sanitized.push({
          ...(isValidUuid(item.id) ? { id: item.id.trim() } : {}),
          title,
          subtitle:
            typeof item.subtitle === "string" && item.subtitle.trim()
              ? item.subtitle.trim().slice(0, 120)
              : "TEMPLATE CONCEPT",
          tag:
            typeof item.tag === "string" && item.tag.trim()
              ? item.tag.trim().slice(0, 80)
              : "GLOBAL PRE-READY",
          thumbnailUrl,
          referenceImagesJson: sanitizeReferenceImages(item.referenceImages),
          prompt:
            typeof item.prompt === "string" ? item.prompt.trim().slice(0, 6000) : "",
          modelOverride:
            typeof item.modelOverride === "string" && item.modelOverride.trim()
              ? item.modelOverride.trim().slice(0, 60)
              : "default",
          isActive: typeof item.isActive === "boolean" ? item.isActive : true,
          isPremium: typeof item.isPremium === "boolean" ? item.isPremium : false,
          sortOrder: sanitized.length,
        });
      }

      const savedRows = await db.transaction(async (tx) => {
        await tx.delete(masterConcepts);

        if (sanitized.length === 0) {
          await tx.insert(activityLogs).values({
            userId: actorUserId,
            actorName: auth.session.name,
            action: "SYNC_MASTER_CONCEPTS",
            tokensDelta: 0,
            status: "success",
            metadata: { count: 0 },
          });
          return [];
        }

        const inserted = await tx
          .insert(masterConcepts)
          .values(
            sanitized.map((c) => ({
              ...(c.id ? { id: c.id } : {}),
              title: c.title,
              subtitle: c.subtitle,
              tag: c.tag,
              thumbnailUrl: c.thumbnailUrl,
              referenceImagesJson: c.referenceImagesJson,
              prompt: c.prompt,
              modelOverride: c.modelOverride,
              isActive: c.isActive,
              isPremium: c.isPremium,
              sortOrder: c.sortOrder,
              createdBy: actorUserId,
              updatedAt: new Date(),
            }))
          )
          .returning();

        await tx.insert(activityLogs).values({
          userId: actorUserId,
          actorName: auth.session.name,
          action: "SYNC_MASTER_CONCEPTS",
          tokensDelta: 0,
          status: "success",
          metadata: { count: inserted.length },
        });

        return inserted;
      });

      return NextResponse.json<MasterConceptsApiResponse>({
        ok: true,
        concepts: savedRows.map(serializeMasterConcept),
      });
    }

    const title =
      typeof body.title === "string"
        ? body.title.trim().toUpperCase().slice(0, 120)
        : "";
    const thumbnailUrl =
      typeof body.thumbnailUrl === "string" ? body.thumbnailUrl.trim() : "";

    if (!title) {
      return NextResponse.json<MasterConceptsApiResponse>(
        { ok: false, error: "Nama konsep wajib diisi." },
        { status: 400 }
      );
    }

    if (!isAllowedMasterConceptImageUrl(thumbnailUrl)) {
      return NextResponse.json<MasterConceptsApiResponse>(
        { ok: false, error: "URL gambar thumbnail konsep tidak valid." },
        { status: 400 }
      );
    }

    const hasExplicitSortOrder =
      typeof body.sortOrder === "number" && Number.isFinite(body.sortOrder);

    const [created] = await db.transaction(async (tx) => {
      if (!hasExplicitSortOrder) {
        await tx
          .update(masterConcepts)
          .set({ sortOrder: sql`${masterConcepts.sortOrder} + 1` });
      }

      const inserted = await tx
        .insert(masterConcepts)
        .values({
          title,
          subtitle:
            typeof body.subtitle === "string" && body.subtitle.trim()
              ? body.subtitle.trim().slice(0, 120)
              : "TEMPLATE CONCEPT",
          tag:
            typeof body.tag === "string" && body.tag.trim()
              ? body.tag.trim().slice(0, 80)
              : "GLOBAL PRE-READY",
          thumbnailUrl,
          referenceImagesJson: sanitizeReferenceImages(body.referenceImages),
          prompt:
            typeof body.prompt === "string" ? body.prompt.trim().slice(0, 6000) : "",
          modelOverride:
            typeof body.modelOverride === "string" && body.modelOverride.trim()
              ? body.modelOverride.trim().slice(0, 60)
              : "default",
          isActive: typeof body.isActive === "boolean" ? body.isActive : true,
          isPremium: typeof body.isPremium === "boolean" ? body.isPremium : false,
          sortOrder: hasExplicitSortOrder
            ? Math.round(body.sortOrder as number)
            : 0,
          createdBy: actorUserId,
          updatedAt: new Date(),
        })
        .returning();

      await tx.insert(activityLogs).values({
        userId: actorUserId,
        actorName: auth.session.name,
        action: "CREATE_MASTER_CONCEPT",
        tokensDelta: 0,
        status: "success",
        metadata: { id: inserted[0]?.id, title },
      });

      return inserted;
    });

    return NextResponse.json<MasterConceptsApiResponse>({
      ok: true,
      concept: serializeMasterConcept(created),
    });
  } catch (error) {
    console.error("POST /api/admin/concepts error:", error);
    return NextResponse.json<MasterConceptsApiResponse>(
      { ok: false, error: "Gagal menyimpan master concept AI." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireAdminSession();
    if (auth.errorResponse) return auth.errorResponse;

    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json<MasterConceptsApiResponse>(
        { ok: false, error: "Payload JSON tidak valid." },
        { status: 400 }
      );
    }

    if (!isValidUuid(body.id)) {
      return NextResponse.json<MasterConceptsApiResponse>(
        { ok: false, error: "ID master concept tidak valid." },
        { status: 400 }
      );
    }
    const conceptId = body.id.trim();

    const updates: Partial<{
      title: string;
      subtitle: string;
      tag: string;
      thumbnailUrl: string;
      referenceImagesJson: string[];
      prompt: string;
      modelOverride: string;
      isActive: boolean;
      isPremium: boolean;
      sortOrder: number;
      updatedAt: Date;
    }> = { updatedAt: new Date() };

    if (typeof body.title === "string" && body.title.trim()) {
      updates.title = body.title.trim().toUpperCase().slice(0, 120);
    }
    if (typeof body.subtitle === "string" && body.subtitle.trim()) {
      updates.subtitle = body.subtitle.trim().slice(0, 120);
    }
    if (typeof body.tag === "string" && body.tag.trim()) {
      updates.tag = body.tag.trim().slice(0, 80);
    }
    if (typeof body.thumbnailUrl === "string") {
      const url = body.thumbnailUrl.trim();
      if (!isAllowedMasterConceptImageUrl(url)) {
        return NextResponse.json<MasterConceptsApiResponse>(
          { ok: false, error: "URL thumbnail konsep tidak valid." },
          { status: 400 }
        );
      }
      updates.thumbnailUrl = url;
    }
    if (body.referenceImages !== undefined) {
      updates.referenceImagesJson = sanitizeReferenceImages(body.referenceImages);
    }
    if (typeof body.prompt === "string") {
      updates.prompt = body.prompt.trim().slice(0, 6000);
    }
    if (typeof body.modelOverride === "string" && body.modelOverride.trim()) {
      updates.modelOverride = body.modelOverride.trim().slice(0, 60);
    }
    if (typeof body.isActive === "boolean") {
      updates.isActive = body.isActive;
    }
    if (typeof body.isPremium === "boolean") {
      updates.isPremium = body.isPremium;
    }
    if (typeof body.sortOrder === "number" && Number.isFinite(body.sortOrder)) {
      updates.sortOrder = Math.round(body.sortOrder);
    }

    const actorUserId = await resolveAdminActorId(auth.session.sub);

    const [updated] = await db.transaction(async (tx) => {
      const rows = await tx
        .update(masterConcepts)
        .set(updates)
        .where(eq(masterConcepts.id, conceptId))
        .returning();

      if (rows[0]) {
        await tx.insert(activityLogs).values({
          userId: actorUserId,
          actorName: auth.session.name,
          action: "UPDATE_MASTER_CONCEPT",
          tokensDelta: 0,
          status: "success",
          metadata: { id: rows[0].id, title: rows[0].title },
        });
      }

      return rows;
    });

    if (!updated) {
      return NextResponse.json<MasterConceptsApiResponse>(
        { ok: false, error: "Master concept tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json<MasterConceptsApiResponse>({
      ok: true,
      concept: serializeMasterConcept(updated),
    });
  } catch (error) {
    console.error("PATCH /api/admin/concepts error:", error);
    return NextResponse.json<MasterConceptsApiResponse>(
      { ok: false, error: "Gagal memperbarui master concept AI." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await requireAdminSession();
    if (auth.errorResponse) return auth.errorResponse;

    const reqUrl = new URL(req.url);
    const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
    const rawId = body?.id ?? reqUrl.searchParams.get("id");

    if (!isValidUuid(rawId)) {
      return NextResponse.json<MasterConceptsApiResponse>(
        { ok: false, error: "ID master concept tidak valid." },
        { status: 400 }
      );
    }
    const conceptId = rawId.trim();
    const actorUserId = await resolveAdminActorId(auth.session.sub);

    const [deleted] = await db.transaction(async (tx) => {
      const rows = await tx
        .delete(masterConcepts)
        .where(eq(masterConcepts.id, conceptId))
        .returning();

      if (rows[0]) {
        await tx.insert(activityLogs).values({
          userId: actorUserId,
          actorName: auth.session.name,
          action: "DELETE_MASTER_CONCEPT",
          tokensDelta: 0,
          status: "success",
          metadata: { id: rows[0].id, title: rows[0].title },
        });
      }

      return rows;
    });

    if (!deleted) {
      return NextResponse.json<MasterConceptsApiResponse>(
        { ok: false, error: "Master concept tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json<MasterConceptsApiResponse>({
      ok: true,
      concept: serializeMasterConcept(deleted),
    });
  } catch (error) {
    console.error("DELETE /api/admin/concepts error:", error);
    return NextResponse.json<MasterConceptsApiResponse>(
      { ok: false, error: "Gagal menghapus master concept AI." },
      { status: 500 }
    );
  }
}
