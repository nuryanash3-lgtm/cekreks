import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { activityLogs, interactiveFlows } from "@/db/schema";
import { authorizeEventAccess } from "@/lib/event-api-auth";
import {
  DEFAULT_FLOW_EDGES,
  DEFAULT_FLOW_NODES,
  type InteractiveFlowApiResponse,
  normalizeFlowEdges,
  normalizeFlowNodes,
  normalizeInteractiveGlobalSettings,
} from "@/lib/interactive-flow-types";

export async function GET(
  _req: Request,
  context: { params: Promise<{ kode: string }> }
) {
  try {
    const { kode } = await context.params;
    const auth = await authorizeEventAccess(kode, "read");
    if (!auth.ok) {
      return NextResponse.json<InteractiveFlowApiResponse>(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const [row] = await db
      .select()
      .from(interactiveFlows)
      .where(eq(interactiveFlows.eventId, auth.event.id))
      .limit(1);

    if (!row) {
      return NextResponse.json<InteractiveFlowApiResponse>({
        ok: true,
        hasSavedFlow: false,
        flow: {
          nodes: DEFAULT_FLOW_NODES,
          edges: DEFAULT_FLOW_EDGES,
          globalSettings: normalizeInteractiveGlobalSettings(null),
        },
      });
    }

    const nodes = normalizeFlowNodes(row.nodesJson);
    const validIds = new Set(nodes.map((n) => n.id));
    const edges = normalizeFlowEdges(row.edgesJson, validIds);
    const globalSettings = normalizeInteractiveGlobalSettings(
      row.globalSettingsJson
    );

    return NextResponse.json<InteractiveFlowApiResponse>({
      ok: true,
      hasSavedFlow: true,
      flow: {
        nodes,
        edges,
        globalSettings,
      },
    });
  } catch (error) {
    console.error("GET /api/events/[kode]/interactive-flow error:", error);
    return NextResponse.json<InteractiveFlowApiResponse>(
      { ok: false, error: "Gagal memuat Interactive Flow event." },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ kode: string }> }
) {
  try {
    const { kode } = await context.params;
    const auth = await authorizeEventAccess(kode, "write");
    if (!auth.ok) {
      return NextResponse.json<InteractiveFlowApiResponse>(
        { ok: false, error: auth.error },
        { status: auth.status }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      nodes?: unknown;
      edges?: unknown;
      globalSettings?: unknown;
    } | null;

    if (!body || typeof body !== "object" || !Array.isArray(body.nodes)) {
      return NextResponse.json<InteractiveFlowApiResponse>(
        { ok: false, error: "Payload nodes Interactive Flow tidak valid." },
        { status: 400 }
      );
    }

    const nodes = normalizeFlowNodes(body.nodes);
    const validIds = new Set(nodes.map((n) => n.id));
    const edges = normalizeFlowEdges(body.edges ?? [], validIds);
    const globalSettings = normalizeInteractiveGlobalSettings(
      body.globalSettings
    );

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .insert(interactiveFlows)
        .values({
          eventId: auth.event.id,
          nodesJson: nodes as unknown as unknown[],
          edgesJson: edges as unknown as unknown[],
          globalSettingsJson: globalSettings as unknown as Record<string, unknown>,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: interactiveFlows.eventId,
          set: {
            nodesJson: nodes as unknown as unknown[],
            edgesJson: edges as unknown as unknown[],
            globalSettingsJson: globalSettings as unknown as Record<string, unknown>,
            updatedAt: now,
          },
        });

      await tx.insert(activityLogs).values({
        userId: auth.session.sub,
        eventId: auth.event.id,
        actorName: auth.session.name,
        action: "UPDATE_INTERACTIVE_FLOW",
        tokensDelta: 0,
        status: "success",
        metadata: {
          code: auth.event.code,
          nodeCount: nodes.length,
          edgeCount: edges.length,
        },
      });
    });

    return NextResponse.json<InteractiveFlowApiResponse>({
      ok: true,
      hasSavedFlow: true,
      flow: {
        nodes,
        edges,
        globalSettings,
      },
    });
  } catch (error) {
    console.error("PUT /api/events/[kode]/interactive-flow error:", error);
    return NextResponse.json<InteractiveFlowApiResponse>(
      { ok: false, error: "Gagal menyimpan Interactive Flow event." },
      { status: 500 }
    );
  }
}
