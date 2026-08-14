import { NextResponse } from "next/server";
import { loadConfig } from "@/lib/config";

export const runtime = "nodejs";

export async function GET() {
  try {
    const config = loadConfig();
    const estimatedMaxRequests = config.keywords.length * config.maxPages;
    return NextResponse.json({
      ...config,
      estimatedMaxRequests,
      freeTierMonthly: 250,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
