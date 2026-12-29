import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { masterConcepts } from "@/db/schema";
import type { MasterConceptsApiResponse } from "@/lib/event-settings-types";
import { serializeMasterConcept } from "@/lib/master-concepts";
import { getSession } from "@/lib/session";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json<MasterConceptsApiResponse>(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  if (session.role !== "admin" && session.role !== "user") {
    return NextResponse.json<MasterConceptsApiResponse>(
      { ok: false, error: "Forbidden" },
      { status: 403 }
    );
  }

  try {
    const rows = await db
      .select()
      .from(masterConcepts)
      .where(eq(masterConcepts.isActive, true))
      .orderBy(asc(masterConcepts.sortOrder), asc(masterConcepts.createdAt));

    return NextResponse.json<MasterConceptsApiResponse>({
      ok: true,
      concepts: rows.map(serializeMasterConcept),
    });
  } catch (error) {
    console.error("GET /api/concepts/templates error:", error);
    return NextResponse.json<MasterConceptsApiResponse>(
      { ok: false, error: "Gagal memuat global template concepts." },
      { status: 500 }
    );
  }
}
