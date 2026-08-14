import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Run } from "@/types/tracker";

const RUNS_DIR = resolve(process.cwd(), "data/runs");

function ensureRunsDir() {
  mkdirSync(RUNS_DIR, { recursive: true });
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

export function saveRun(run: Run): string {
  ensureRunsDir();
  const filePath = resolve(RUNS_DIR, `${run.id}.json`);
  writeFileSync(filePath, JSON.stringify(run, null, 2));
  return filePath;
}

export function listRuns(): Run[] {
  ensureRunsDir();
  const files = readdirSync(RUNS_DIR).filter(isRunFile).sort().reverse();
  return files.map((file) => {
    const text = readFileSync(resolve(RUNS_DIR, file), "utf8");
    return JSON.parse(text) as Run;
  });
}

export function getRun(id: string): Run | null {
  ensureRunsDir();
  if (!/^\d{4}-\d{2}-\d{2}-\d{4}$/.test(id)) return null;
  try {
    const text = readFileSync(resolve(RUNS_DIR, `${id}.json`), "utf8");
    return JSON.parse(text) as Run;
  } catch {
    return null;
  }
}

export function getLatestRun(): Run | null {
  const runs = listRuns();
  return runs[0] ?? null;
}
