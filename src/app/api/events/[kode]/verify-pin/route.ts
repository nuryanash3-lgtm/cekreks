import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { eventSettings } from "@/db/schema";
import { authorizeEventAccess } from "@/lib/event-api-auth";
import { normalizeIdentityConfig } from "@/lib/event-settings-types";

function constantTimePinEqual(expected: string, actual: string): boolean {
  const expectedDigest = crypto.createHash("sha256").update(expected, "utf8").digest();
  const actualDigest = crypto.createHash("sha256").update(actual, "utf8").digest();
  return crypto.timingSafeEqual(expectedDigest, actualDigest);
}

export async function POST(
  req: Request,
  context: { params: Promise<{ kode: string }> }
) {
  try {
    const { kode } = await context.params;
    const auth = await authorizeEventAccess(kode, "read");
    if (!auth.ok) {
      return NextResponse.json(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      pin?: unknown;
    } | null;

    const submittedPin =
      typeof body?.pin === "string" ? body.pin.trim() : "";

    const [settingsRow] = await db
      .select()
      .from(eventSettings)
      .where(eq(eventSettings.eventId, auth.event.id))
      .limit(1);

    const identity = normalizeIdentityConfig(settingsRow?.identityConfig);
    if (!identity.securityPinEnabled || !identity.securityPin) {
      return NextResponse.json({ ok: true, required: false });
    }

    if (!submittedPin) {
      return NextResponse.json(
        { ok: false, error: "Masukkan kode Security PIN terlebih dahulu." },
        { status: 400 }
      );
    }

    if (!constantTimePinEqual(identity.securityPin, submittedPin)) {
      return NextResponse.json(
        { ok: false, error: "Kode Security PIN salah. Silakan coba lagi." },
        { status: 403 }
      );
    }

    return NextResponse.json({ ok: true, required: true });
  } catch (error) {
    console.error("POST /api/events/[kode]/verify-pin error:", error);
    return NextResponse.json(
      { ok: false, error: "Gagal memverifikasi Security PIN." },
      { status: 500 }
    );
  }
}
