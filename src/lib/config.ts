import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { TrackerConfig } from "@/types/tracker";

export function loadConfig(): TrackerConfig {
  const path = resolve(process.cwd(), "config/tracker.json");
  const raw = JSON.parse(readFileSync(path, "utf8")) as Partial<TrackerConfig>;

  if (!raw.domain || !raw.location || !Array.isArray(raw.keywords)) {
    throw new Error("config/tracker.json is missing required fields");
  }

  return {
    domain: raw.domain,
    location: raw.location,
    gl: raw.gl ?? "us",
    hl: raw.hl ?? "en",
    device: raw.device ?? "desktop",
    maxPages: raw.maxPages ?? 3,
    keywords: raw.keywords,
  };
}
