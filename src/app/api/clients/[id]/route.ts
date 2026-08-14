import { NextResponse } from "next/server";
import { loadClient, toTrackerConfig } from "@/lib/clients";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const client = loadClient(id);
    const config = toTrackerConfig(client);
    return NextResponse.json({
      client,
      ...config,
      estimatedMaxRequests: config.keywords.length * config.maxPages,
      freeTierMonthly: 250,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes("not found") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
