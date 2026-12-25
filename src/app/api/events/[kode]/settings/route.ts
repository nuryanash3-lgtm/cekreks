import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { activityLogs, events, eventSettings } from "@/db/schema";
import {
  type EventIdentityConfig,
  type EventOutputConfig,
  type EventSettingsApiResponse,
  type GuestDownloadConfig,
  isDefaultVideoTemplateUrl,
  normalizeGuestDownloadConfig,
  normalizeIdentityConfig,
  normalizeOutputConfig,
  normalizePrintSettingsConfig,
  normalizeScreenKonvensionalConfig,
  type PrintSettingsConfig,
  type ScreenKonvensionalConfig,
} from "@/lib/event-settings-types";
import { getSession } from "@/lib/session";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRESET_CLASS_REGEX = /^tpl-[a-z0-9-]+$/i;

function isValidUuid(value: string | undefined): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

function normalizeCode(rawKode: string): string {
  return decodeURIComponent(rawKode).trim().toUpperCase();
}

function isAllowedMediaValue(
  type: EventIdentityConfig["backgroundType"],
  value: string
): boolean {
  if (type === "preset") {
    return PRESET_CLASS_REGEX.test(value);
  }
  if (type === "video" && isDefaultVideoTemplateUrl(value)) {
    return true;
  }
  if (value.startsWith("/uploads/events/") && !value.includes("..")) {
    return true;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isAllowedLogoUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith("/uploads/events/") && !value.includes("..")) {
    return true;
  }
  if (
    /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[a-z0-9+/=]+$/i.test(
      value
    ) &&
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
    const session = await getSession();
    if (!session) {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (session.role !== "event_guest" && !isValidUuid(session.sub)) {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Sesi pengguna tidak valid. Silakan login ulang." },
        { status: 401 }
      );
    }

    const { kode } = await context.params;
    const code = normalizeCode(kode);
    if (!code || code.length > 12) {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Kode event tidak valid." },
        { status: 400 }
      );
    }

    const [event] = await db
      .select()
      .from(events)
      .where(eq(events.code, code))
      .limit(1);

    if (!event) {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Event tidak ditemukan." },
        { status: 404 }
      );
    }

    if (session.role === "event_guest") {
      const guestCode = session.eventCode?.trim().toUpperCase();
      if (
        !guestCode ||
        guestCode !== event.code.toUpperCase() ||
        !event.isPublic
      ) {
        return NextResponse.json<EventSettingsApiResponse>(
          { ok: false, error: "Forbidden" },
          { status: 403 }
        );
      }
    } else if (session.role === "user") {
      const isOwner = event.ownerId === session.sub;
      if (!isOwner && !event.isPublic) {
        return NextResponse.json<EventSettingsApiResponse>(
          { ok: false, error: "Forbidden" },
          { status: 403 }
        );
      }
    } else if (session.role !== "admin") {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    const [settingsRow] = await db
      .select()
      .from(eventSettings)
      .where(eq(eventSettings.eventId, event.id))
      .limit(1);

    const canReadPinSecret =
      session.role === "admin" ||
      (session.role === "user" && event.ownerId === session.sub);
    const savedIdentity = normalizeIdentityConfig(settingsRow?.identityConfig);
    const securityPinRequired =
      savedIdentity.securityPinEnabled && savedIdentity.securityPin.length > 0;
    const responseIdentity: EventIdentityConfig = canReadPinSecret
      ? savedIdentity
      : { ...savedIdentity, securityPin: "" };

    return NextResponse.json<EventSettingsApiResponse>({
      ok: true,
      securityPinRequired,
      event: {
        id: event.id,
        code: event.code,
        title: event.title,
        description: event.description,
        isPublic: event.isPublic,
      },
      settings: {
        identityConfig: responseIdentity,
        outputConfig: normalizeOutputConfig(settingsRow?.outputConfig),
        screenEditorConfig: normalizeScreenKonvensionalConfig(
          settingsRow?.screenEditorConfig
        ),
        guestDownloadConfig: normalizeGuestDownloadConfig(
          settingsRow?.guestDownloadConfig
        ),
        printConfig: normalizePrintSettingsConfig(settingsRow?.printConfig),
      },
    });
  } catch (error) {
    console.error("GET /api/events/[kode]/settings error:", error);
    return NextResponse.json<EventSettingsApiResponse>(
      { ok: false, error: "Gagal mengambil pengaturan event." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ kode: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (session.role !== "admin" && session.role !== "user") {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    if (!isValidUuid(session.sub)) {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Sesi pengguna tidak valid. Silakan login ulang." },
        { status: 401 }
      );
    }

    const { kode } = await context.params;
    const code = normalizeCode(kode);
    if (!code || code.length > 12) {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Kode event tidak valid." },
        { status: 400 }
      );
    }

    const [event] = await db
      .select()
      .from(events)
      .where(eq(events.code, code))
      .limit(1);

    if (!event) {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Event tidak ditemukan." },
        { status: 404 }
      );
    }

    const canWrite = session.role === "admin" || event.ownerId === session.sub;
    if (!canWrite) {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      title?: unknown;
      description?: unknown;
      identityConfig?: unknown;
      outputConfig?: unknown;
      screenEditorConfig?: unknown;
      guestDownloadConfig?: unknown;
      printConfig?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Payload JSON tidak valid." },
        { status: 400 }
      );
    }

    const eventUpdates: Partial<{
      title: string;
      description: string | null;
      updatedAt: Date;
    }> = {};

    if (body.title !== undefined) {
      if (typeof body.title !== "string" || !body.title.trim()) {
        return NextResponse.json<EventSettingsApiResponse>(
          { ok: false, error: "Nama event tidak boleh kosong." },
          { status: 400 }
        );
      }
      eventUpdates.title = body.title.trim();
    }

    if (body.description !== undefined) {
      if (body.description === null) {
        eventUpdates.description = null;
      } else if (typeof body.description === "string") {
        const trimmed = body.description.trim();
        eventUpdates.description = trimmed.length > 0 ? trimmed : null;
      } else {
        return NextResponse.json<EventSettingsApiResponse>(
          { ok: false, error: "Deskripsi event tidak valid." },
          { status: 400 }
        );
      }
    }

    let normalizedIdentity: EventIdentityConfig | null = null;
    const hasCustomBackgroundsField =
      body.identityConfig !== undefined &&
      body.identityConfig !== null &&
      typeof body.identityConfig === "object" &&
      "customBackgrounds" in (body.identityConfig as Record<string, unknown>);
    const hasSecurityPinField =
      body.identityConfig !== undefined &&
      body.identityConfig !== null &&
      typeof body.identityConfig === "object" &&
      "securityPin" in (body.identityConfig as Record<string, unknown>);
    const hasSecurityPinEnabledField =
      body.identityConfig !== undefined &&
      body.identityConfig !== null &&
      typeof body.identityConfig === "object" &&
      "securityPinEnabled" in (body.identityConfig as Record<string, unknown>);

    if (body.identityConfig !== undefined) {
      normalizedIdentity = normalizeIdentityConfig(body.identityConfig);
      if (
        !isAllowedMediaValue(
          normalizedIdentity.backgroundType,
          normalizedIdentity.backgroundValue
        )
      ) {
        return NextResponse.json<EventSettingsApiResponse>(
          {
            ok: false,
            error:
              "URL atau template background tidak valid. Silakan unggah ulang media atau pilih template bawaan.",
          },
          { status: 400 }
        );
      }

      const hasInvalidCustomItem = normalizedIdentity.customBackgrounds.some(
        (item) => !isAllowedMediaValue(item.type, item.url)
      );
      if (hasInvalidCustomItem) {
        return NextResponse.json<EventSettingsApiResponse>(
          {
            ok: false,
            error: "Daftar template media custom mengandung URL yang tidak valid.",
          },
          { status: 400 }
        );
      }

      if (!isAllowedLogoUrl(normalizedIdentity.logoUrl)) {
        return NextResponse.json<EventSettingsApiResponse>(
          {
            ok: false,
            error: "URL logo tidak valid atau ukuran file terlalu besar.",
          },
          { status: 400 }
        );
      }
    }

    let normalizedOutput: EventOutputConfig | null = null;
    const hasCustomOverlaysField =
      body.outputConfig !== undefined &&
      body.outputConfig !== null &&
      typeof body.outputConfig === "object" &&
      "customOverlays" in (body.outputConfig as Record<string, unknown>);
    const hasOverlayUrlField =
      body.outputConfig !== undefined &&
      body.outputConfig !== null &&
      typeof body.outputConfig === "object" &&
      "overlayUrl" in (body.outputConfig as Record<string, unknown>);

    if (body.outputConfig !== undefined) {
      if (
        !body.outputConfig ||
        typeof body.outputConfig !== "object" ||
        Array.isArray(body.outputConfig)
      ) {
        return NextResponse.json<EventSettingsApiResponse>(
          { ok: false, error: "Konfigurasi output tidak valid." },
          { status: 400 }
        );
      }

      const rawOutput = body.outputConfig as Record<string, unknown>;
      normalizedOutput = normalizeOutputConfig(rawOutput);
      if (
        normalizedOutput.overlayUrl &&
        !isAllowedLogoUrl(normalizedOutput.overlayUrl)
      ) {
        return NextResponse.json<EventSettingsApiResponse>(
          {
            ok: false,
            error: "URL overlay PNG tidak valid atau ukuran terlalu besar.",
          },
          { status: 400 }
        );
      }
      if (
        normalizedOutput.customOverlays.some((item) => !isAllowedLogoUrl(item.url))
      ) {
        return NextResponse.json<EventSettingsApiResponse>(
          {
            ok: false,
            error: "Daftar template overlay mengandung URL yang tidak valid.",
          },
          { status: 400 }
        );
      }
    }

    let normalizedScreen: ScreenKonvensionalConfig | null = null;
    if (body.screenEditorConfig !== undefined) {
      if (
        !body.screenEditorConfig ||
        typeof body.screenEditorConfig !== "object" ||
        Array.isArray(body.screenEditorConfig)
      ) {
        return NextResponse.json<EventSettingsApiResponse>(
          { ok: false, error: "Konfigurasi Screen Konvensional tidak valid." },
          { status: 400 }
        );
      }
      normalizedScreen = normalizeScreenKonvensionalConfig(body.screenEditorConfig);
    }

    let normalizedGuestDownload: GuestDownloadConfig | null = null;
    if (body.guestDownloadConfig !== undefined) {
      if (
        !body.guestDownloadConfig ||
        typeof body.guestDownloadConfig !== "object" ||
        Array.isArray(body.guestDownloadConfig)
      ) {
        return NextResponse.json<EventSettingsApiResponse>(
          { ok: false, error: "Konfigurasi Guest Download Page tidak valid." },
          { status: 400 }
        );
      }
      normalizedGuestDownload = normalizeGuestDownloadConfig(
        body.guestDownloadConfig
      );
      if (
        normalizedGuestDownload.customBgUrl &&
        !isAllowedMediaValue(
          normalizedGuestDownload.customBgType ?? "image",
          normalizedGuestDownload.customBgUrl
        )
      ) {
        return NextResponse.json<EventSettingsApiResponse>(
          {
            ok: false,
            error: "URL background custom Guest Download Page tidak valid.",
          },
          { status: 400 }
        );
      }
    }

    let normalizedPrintConfig: PrintSettingsConfig | null = null;
    if (body.printConfig !== undefined) {
      if (
        !body.printConfig ||
        typeof body.printConfig !== "object" ||
        Array.isArray(body.printConfig)
      ) {
        return NextResponse.json<EventSettingsApiResponse>(
          { ok: false, error: "Konfigurasi Print Settings tidak valid." },
          { status: 400 }
        );
      }
      normalizedPrintConfig = normalizePrintSettingsConfig(body.printConfig);
    }

    if (
      Object.keys(eventUpdates).length === 0 &&
      !normalizedIdentity &&
      !normalizedOutput &&
      !normalizedScreen &&
      !normalizedGuestDownload &&
      !normalizedPrintConfig
    ) {
      return NextResponse.json<EventSettingsApiResponse>(
        { ok: false, error: "Tidak ada perubahan yang diberikan." },
        { status: 400 }
      );
    }

    const result = await db.transaction(async (tx) => {
      let currentEvent = event;
      if (Object.keys(eventUpdates).length > 0) {
        const [updated] = await tx
          .update(events)
          .set({
            ...eventUpdates,
            updatedAt: new Date(),
          })
          .where(eq(events.id, event.id))
          .returning();
        if (updated) {
          currentEvent = updated;
        }
      }

      const [existingRow] = await tx
        .select()
        .from(eventSettings)
        .where(eq(eventSettings.eventId, event.id))
        .limit(1);

      let finalIdentity: EventIdentityConfig | null = null;
      if (normalizedIdentity) {
        finalIdentity = normalizedIdentity;
        if (
          !hasCustomBackgroundsField ||
          !hasSecurityPinField ||
          !hasSecurityPinEnabledField
        ) {
          const existingConfig = normalizeIdentityConfig(existingRow?.identityConfig);
          finalIdentity = {
            ...normalizedIdentity,
            ...(!hasCustomBackgroundsField
              ? { customBackgrounds: existingConfig.customBackgrounds }
              : {}),
            ...(!hasSecurityPinField
              ? { securityPin: existingConfig.securityPin }
              : {}),
            ...(!hasSecurityPinEnabledField
              ? { securityPinEnabled: existingConfig.securityPinEnabled }
              : {}),
          };
        }
      }

      let finalOutput: EventOutputConfig | null = null;
      if (normalizedOutput) {
        const existingOutput = normalizeOutputConfig(existingRow?.outputConfig);
        finalOutput = {
          ...normalizedOutput,
          ...(hasOverlayUrlField
            ? {}
            : {
                overlayUrl: existingOutput.overlayUrl,
                overlayName: existingOutput.overlayName,
                overlayDimensions: existingOutput.overlayDimensions,
              }),
          customOverlays: hasCustomOverlaysField
            ? normalizedOutput.customOverlays
            : existingOutput.customOverlays,
        };
      }

      let savedSettingsRow = existingRow;
      if (
        finalIdentity ||
        finalOutput ||
        normalizedScreen ||
        normalizedGuestDownload ||
        normalizedPrintConfig
      ) {
        const now = new Date();
        const insertValues: {
          eventId: string;
          identityConfig?: Record<string, unknown>;
          outputConfig?: Record<string, unknown>;
          screenEditorConfig?: Record<string, unknown>;
          guestDownloadConfig?: Record<string, unknown>;
          printConfig?: Record<string, unknown>;
          updatedAt: Date;
        } = {
          eventId: event.id,
          updatedAt: now,
        };
        const updateSet: {
          identityConfig?: Record<string, unknown>;
          outputConfig?: Record<string, unknown>;
          screenEditorConfig?: Record<string, unknown>;
          guestDownloadConfig?: Record<string, unknown>;
          printConfig?: Record<string, unknown>;
          updatedAt: Date;
        } = {
          updatedAt: now,
        };

        if (finalIdentity) {
          const identityRecord = finalIdentity as unknown as Record<string, unknown>;
          insertValues.identityConfig = identityRecord;
          updateSet.identityConfig = identityRecord;
        }
        if (finalOutput) {
          const outputRecord = finalOutput as unknown as Record<string, unknown>;
          insertValues.outputConfig = outputRecord;
          updateSet.outputConfig = outputRecord;
        }
        if (normalizedScreen) {
          const screenRecord = normalizedScreen as unknown as Record<string, unknown>;
          insertValues.screenEditorConfig = screenRecord;
          updateSet.screenEditorConfig = screenRecord;
        }
        if (normalizedGuestDownload) {
          const guestRecord = normalizedGuestDownload as unknown as Record<string, unknown>;
          insertValues.guestDownloadConfig = guestRecord;
          updateSet.guestDownloadConfig = guestRecord;
        }
        if (normalizedPrintConfig) {
          const printRecord = normalizedPrintConfig as unknown as Record<string, unknown>;
          insertValues.printConfig = printRecord;
          updateSet.printConfig = printRecord;
        }

        const [upserted] = await tx
          .insert(eventSettings)
          .values(insertValues)
          .onConflictDoUpdate({
            target: eventSettings.eventId,
            set: updateSet,
          })
          .returning();
        savedSettingsRow = upserted ?? existingRow;
      }

      const savedIdentity = normalizeIdentityConfig(savedSettingsRow?.identityConfig);
      const savedOutput = normalizeOutputConfig(savedSettingsRow?.outputConfig);
      const savedScreen = normalizeScreenKonvensionalConfig(
        savedSettingsRow?.screenEditorConfig
      );
      const savedGuestDownload = normalizeGuestDownloadConfig(
        savedSettingsRow?.guestDownloadConfig
      );
      const savedPrintConfig = normalizePrintSettingsConfig(
        savedSettingsRow?.printConfig
      );

      await tx.insert(activityLogs).values({
        userId: session.sub,
        eventId: currentEvent.id,
        actorName: session.name,
        action: "UPDATE_EVENT_SETTINGS",
        tokensDelta: 0,
        status: "success",
        metadata: {
          code: currentEvent.code,
          title: currentEvent.title,
          backgroundType: savedIdentity.backgroundType,
          securityPinEnabled: savedIdentity.securityPinEnabled,
          aspectRatio: savedOutput.aspectRatio,
          activeCaptureMode: savedScreen.activeMode,
          enablePrinting: savedPrintConfig.enablePrinting,
          printAuto: savedPrintConfig.printAuto,
        },
      });

      return {
        currentEvent,
        savedIdentity,
        savedOutput,
        savedScreen,
        savedGuestDownload,
        savedPrintConfig,
      };
    });

    return NextResponse.json<EventSettingsApiResponse>({
      ok: true,
      securityPinRequired:
        result.savedIdentity.securityPinEnabled &&
        result.savedIdentity.securityPin.length > 0,
      event: {
        id: result.currentEvent.id,
        code: result.currentEvent.code,
        title: result.currentEvent.title,
        description: result.currentEvent.description,
        isPublic: result.currentEvent.isPublic,
      },
      settings: {
        identityConfig: result.savedIdentity,
        outputConfig: result.savedOutput,
        screenEditorConfig: result.savedScreen,
        guestDownloadConfig: result.savedGuestDownload,
        printConfig: result.savedPrintConfig,
      },
    });
  } catch (error) {
    console.error("PATCH /api/events/[kode]/settings error:", error);
    return NextResponse.json<EventSettingsApiResponse>(
      { ok: false, error: "Gagal menyimpan pengaturan event." },
      { status: 500 }
    );
  }
}
