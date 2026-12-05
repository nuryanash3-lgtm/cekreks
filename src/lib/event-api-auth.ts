import { eq } from "drizzle-orm";
import { db } from "@/db";
import { events, type Event } from "@/db/schema";
import { getSession, type SessionPayload } from "@/lib/session";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | undefined): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

export function normalizeEventCodeParam(rawKode: string): string {
  return decodeURIComponent(rawKode).trim().toUpperCase();
}

export type EventAuthResult =
  | { ok: true; session: SessionPayload; event: Event }
  | { ok: false; status: number; error: string };

/**
 * Authorizes read or write access to an event-scoped endpoint by event code.
 */
export async function authorizeEventAccess(
  rawKode: string,
  mode: "read" | "write"
): Promise<EventAuthResult> {
  const session = await getSession();
  if (!session) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  if (mode === "write") {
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
  } else if (session.role !== "event_guest" && !isValidUuid(session.sub)) {
    return {
      ok: false,
      status: 401,
      error: "Sesi pengguna tidak valid. Silakan login ulang.",
    };
  }

  const code = normalizeEventCodeParam(rawKode);
  if (!code || code.length > 12) {
    return { ok: false, status: 400, error: "Kode event tidak valid." };
  }

  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.code, code))
    .limit(1);

  if (!event) {
    return { ok: false, status: 404, error: "Event tidak ditemukan." };
  }

  if (mode === "write") {
    const canWrite = session.role === "admin" || event.ownerId === session.sub;
    if (!canWrite) {
      return { ok: false, status: 403, error: "Forbidden" };
    }
    return { ok: true, session, event };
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
