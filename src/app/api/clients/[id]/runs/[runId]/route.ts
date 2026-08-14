import { NextResponse } from "next/server";
import { loadClient } from "@/lib/clients";
import { getRun } from "@/lib/runs";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; runId: string }> },
) {
  try {
    const { id: clientId, runId } = await context.params;
    loadClient(clientId);
    const run = getRun(clientId, runId);
    if (!run) {
      return NextResponse.json({ error: "Run not found" }, { status: 404 });
    }
    return NextResponse.json({ run });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes("not found") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
