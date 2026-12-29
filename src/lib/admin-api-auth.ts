import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getSession, type SessionPayload } from "@/lib/session";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Verifies that the current request has a valid admin session.
 */
export async function requireAdminSession(): Promise<
  | { session: SessionPayload; errorResponse?: never }
  | { session?: never; errorResponse: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return {
      errorResponse: NextResponse.json(
        { ok: false, error: "Autentikasi diperlukan." },
        { status: 401 }
      ),
    };
  }
  if (session.role !== "admin") {
    return {
      errorResponse: NextResponse.json(
        { ok: false, error: "Akses ditolak. Hanya admin yang diizinkan." },
        { status: 403 }
      ),
    };
  }
  return { session };
}

/**
 * Resolves a valid actor UUID from the session subject, or null if absent.
 */
export async function resolveAdminActorId(
  sessionSub: string
): Promise<string | null> {
  if (!UUID_REGEX.test(sessionSub)) {
    return null;
  }
  const [actor] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, sessionSub))
    .limit(1);
  return actor?.id ?? null;
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}
