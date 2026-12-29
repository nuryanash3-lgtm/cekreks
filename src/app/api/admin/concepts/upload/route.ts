import { NextResponse } from "next/server";
import { db } from "@/db";
import { activityLogs } from "@/db/schema";
import { requireAdminSession, resolveAdminActorId } from "@/lib/admin-api-auth";
import type {
  PresignedEventMediaResponse,
  UploadedEventMediaResponse,
} from "@/lib/event-settings-types";
import {
  ALLOWED_IMAGE_MIMES,
  createPresignedAdminConceptUpload,
  MAX_IMAGE_BYTES,
  saveAdminConceptMediaFile,
  StorageConfigError,
  StorageReadOnlyError,
  verifyUploadedAdminConceptInR2,
} from "@/lib/media-storage";

function validateConceptImage(mimeType: string, sizeBytes: number): string | null {
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
    return "Format gambar harus PNG, JPG/JPEG, atau WEBP.";
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return "File kosong tidak dapat diunggah.";
  }
  if (sizeBytes > MAX_IMAGE_BYTES) {
    return "Ukuran maksimal gambar adalah 2MB.";
  }
  return null;
}

export async function POST(req: Request) {
  try {
    const auth = await requireAdminSession();
    if (auth.errorResponse) return auth.errorResponse;

    const actorUserId = await resolveAdminActorId(auth.session.sub);
    const contentType = (req.headers.get("content-type") ?? "").toLowerCase();

    if (contentType.includes("application/json")) {
      const body = (await req.json().catch(() => null)) as {
        action?: unknown;
        mimeType?: unknown;
        sizeBytes?: unknown;
        objectKey?: unknown;
        originalName?: unknown;
      } | null;

      if (!body || typeof body !== "object") {
        return NextResponse.json<UploadedEventMediaResponse>(
          { ok: false, error: "Payload JSON tidak valid." },
          { status: 400 }
        );
      }

      if (body.action === "presign") {
        const mimeType =
          typeof body.mimeType === "string"
            ? body.mimeType.trim().toLowerCase()
            : "";
        const sizeBytes = Number(body.sizeBytes);
        const validationError = validateConceptImage(mimeType, sizeBytes);
        if (validationError) {
          return NextResponse.json<PresignedEventMediaResponse>(
            { ok: false, error: validationError },
            { status: 400 }
          );
        }

        const presigned = await createPresignedAdminConceptUpload({
          mimeType,
          sizeBytes,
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
        const verified = await verifyUploadedAdminConceptInR2({ objectKey });

        await db.insert(activityLogs).values({
          userId: actorUserId,
          actorName: auth.session.name,
          action: "UPLOAD_MASTER_CONCEPT_MEDIA",
          tokensDelta: 0,
          status: "success",
          metadata: {
            url: verified.url,
            sizeBytes: verified.sizeBytes,
            originalName: originalName || verified.fileName,
            storageProvider: "cloudflare-r2-presigned",
          },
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
        });
      }

      return NextResponse.json<UploadedEventMediaResponse>(
        { ok: false, error: "Action upload tidak valid." },
        { status: 400 }
      );
    }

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

    const mimeType = rawFile.type.trim().toLowerCase();
    const validationError = validateConceptImage(mimeType, rawFile.size);
    if (validationError) {
      return NextResponse.json<UploadedEventMediaResponse>(
        { ok: false, error: validationError },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await rawFile.arrayBuffer());
    const saved = await saveAdminConceptMediaFile({ buffer, mimeType });

    await db.insert(activityLogs).values({
      userId: actorUserId,
      actorName: auth.session.name,
      action: "UPLOAD_MASTER_CONCEPT_MEDIA",
      tokensDelta: 0,
      status: "success",
      metadata: {
        url: saved.url,
        sizeBytes: saved.sizeBytes,
        originalName: rawFile.name,
        storageProvider: "cloudflare-r2",
      },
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
    console.error("POST /api/admin/concepts/upload error:", error);
    return NextResponse.json<UploadedEventMediaResponse>(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Gagal mengunggah media master concept.",
      },
      { status: 500 }
    );
  }
}
