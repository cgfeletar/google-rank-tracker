import { NextResponse } from "next/server";
import { createClient, listClients } from "@/lib/clients";
import { getLatestRun, listRuns } from "@/lib/runs";

export const runtime = "nodejs";

export async function GET() {
  try {
    const clients = listClients().map((client) => {
      const latest = getLatestRun(client.id);
      const runs = listRuns(client.id);
      return {
        id: client.id,
        name: client.name,
        domain: client.domain,
        location: client.location,
        keywordCount: client.keywords.length,
        runCount: runs.length,
        latestRunDate: latest?.date ?? null,
        latestApiRequests: latest?.apiRequestsUsed ?? null,
      };
    });
    return NextResponse.json({ clients });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      domain?: string;
      location?: string;
      keywords?: string[] | string;
    };

    const keywords = Array.isArray(body.keywords)
      ? body.keywords
      : typeof body.keywords === "string"
        ? body.keywords.split(/[\n,]/).map((k) => k.trim()).filter(Boolean)
        : [];

    const client = createClient({
      name: body.name ?? "",
      domain: body.domain ?? "",
      location: body.location ?? "",
      keywords,
    });

    return NextResponse.json({ client }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes("already exists") ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
