import { loadClient, toTrackerConfig } from "@/lib/clients";
import { runTracker } from "@/lib/rank";
import {
  runIdFromDate,
  saveRun,
  listRuns,
  getLatestRun,
  getRun,
} from "@/lib/runs";
import type { Result, Run } from "@/types/tracker";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: clientId } = await context.params;
    loadClient(clientId); // validate exists
    const { searchParams } = new URL(request.url);
    if (searchParams.get("latest") === "1") {
      return NextResponse.json({ run: getLatestRun(clientId) });
    }
    const runs = listRuns(clientId).map((run) => ({
      id: run.id,
      date: run.date,
      domain: run.domain,
      location: run.location,
      apiRequestsUsed: run.apiRequestsUsed,
      keywordCount: run.results.length,
      status: run.status ?? "complete",
    }));
    return NextResponse.json({ runs });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes("not found") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: clientId } = await context.params;
  const { searchParams } = new URL(request.url);
  const resumeId = searchParams.get("resume");

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: unknown) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(data)}\n\n`),
        );
      };

      try {
        const client = loadClient(clientId);
        const config = toTrackerConfig(client);
        const now = new Date();

        let run: Run;
        let existingResults: Result[] = [];

        if (resumeId) {
          const prior = getRun(clientId, resumeId);
          if (!prior) {
            send({ type: "error", message: `Run ${resumeId} not found` });
            return;
          }
          if ((prior.status ?? "complete") === "complete") {
            send({
              type: "error",
              message: `Run ${resumeId} is already complete`,
            });
            return;
          }
          run = { ...prior, clientId, status: "partial" };
          existingResults = prior.results;
          send({
            type: "start",
            id: run.id,
            total: config.keywords.length,
            domain: config.domain,
            location: config.location,
            date: run.date,
            resume: true,
            alreadyDone: existingResults.length,
            estimatedMaxRequests:
              (config.keywords.length - existingResults.length) *
              config.maxPages,
          });
        } else {
          const id = runIdFromDate(now);
          run = {
            id,
            clientId,
            date: now.toISOString(),
            domain: config.domain,
            location: config.location,
            serpParams: {
              engine: "google",
              location: config.location,
              gl: config.gl,
              hl: config.hl,
              device: config.device,
              maxPages: config.maxPages,
            },
            status: "partial",
            apiRequestsUsed: 0,
            results: [],
          };
          saveRun(clientId, run);
          send({
            type: "start",
            id: run.id,
            total: config.keywords.length,
            domain: config.domain,
            location: config.location,
            date: run.date,
            estimatedMaxRequests: config.keywords.length * config.maxPages,
          });
        }

        const { results, apiRequestsUsed } = await runTracker(config, {
          existingResults,
          startingApiRequests: run.apiRequestsUsed,
          onKeyword: (progress) => {
            const doneKeywords = new Set(existingResults.map((r) => r.keyword));
            if (!doneKeywords.has(progress.keyword)) {
              run = {
                ...run,
                status: "partial",
                apiRequestsUsed: progress.apiRequestsUsed,
                results: [
                  ...run.results.filter((r) => r.keyword !== progress.keyword),
                  progress.result,
                ],
              };
              const byKw = new Map(run.results.map((r) => [r.keyword, r]));
              run.results = config.keywords
                .map((kw) => byKw.get(kw))
                .filter((r): r is NonNullable<typeof r> => Boolean(r));
              saveRun(clientId, run);
            }

            send({
              type: "keyword",
              index: progress.index,
              total: progress.total,
              keyword: progress.keyword,
              result: progress.result,
              apiRequestsUsed: progress.apiRequestsUsed,
            });
          },
        });

        run = {
          ...run,
          status: "complete",
          apiRequestsUsed,
          results,
        };
        saveRun(clientId, run);
        send({ type: "done", run });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
