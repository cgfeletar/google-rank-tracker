import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Run } from "@/types/tracker";

const RUNS_ROOT = resolve(process.cwd(), "data/runs");

function clientRunsDir(clientId: string): string {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clientId)) {
    throw new Error(`Invalid client id: ${clientId}`);
  }
  return resolve(RUNS_ROOT, clientId);
}

function ensureClientRunsDir(clientId: string) {
  mkdirSync(clientRunsDir(clientId), { recursive: true });
}

/** Filename stem: YYYY-MM-DD-HHmm in local time. */
export function runIdFromDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}-${hh}${mm}`;
}

function isRunFile(name: string): boolean {
  return /^\d{4}-\d{2}-\d{2}-\d{4}\.json$/.test(name);
}

export function saveRun(clientId: string, run: Run): string {
  ensureClientRunsDir(clientId);
  const filePath = resolve(clientRunsDir(clientId), `${run.id}.json`);
  writeFileSync(filePath, JSON.stringify(run, null, 2));
  return filePath;
}

export function listRuns(clientId: string): Run[] {
  ensureClientRunsDir(clientId);
  const files = readdirSync(clientRunsDir(clientId))
    .filter(isRunFile)
    .sort()
    .reverse();
  return files.map((file) => {
    const text = readFileSync(resolve(clientRunsDir(clientId), file), "utf8");
    const run = JSON.parse(text) as Run;
    return { ...run, clientId: run.clientId ?? clientId };
  });
}

export function getRun(clientId: string, id: string): Run | null {
  ensureClientRunsDir(clientId);
  if (!/^\d{4}-\d{2}-\d{2}-\d{4}$/.test(id)) return null;
  try {
    const text = readFileSync(
      resolve(clientRunsDir(clientId), `${id}.json`),
      "utf8",
    );
    const run = JSON.parse(text) as Run;
    return { ...run, clientId: run.clientId ?? clientId };
  } catch {
    return null;
  }
}

export function getLatestRun(clientId: string): Run | null {
  const runs = listRuns(clientId);
  return runs[0] ?? null;
}
