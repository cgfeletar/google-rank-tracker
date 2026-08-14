/**
 * Rebuild a partial/complete run from SerpApi archive JSON files.
 * Archive fetches do not spend search credits.
 *
 * How to restore (archive fetches do not spend credits):
 * 1. Open https://serpapi.com/searches while logged in
 * 2. Put search IDs in data/runs/_archive/_searches_index.json:
 *    ["abc123", "def456"]
 *    Or pass them on the CLI: node scripts/restore-from-archive.mjs <id> …
 *    Or drop full response JSON files into data/runs/_archive/*.json
 * 3. Run: node scripts/restore-from-archive.mjs
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { resolve, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const archiveDir = resolve(root, "data/runs/_archive");
const config = JSON.parse(
  readFileSync(resolve(root, "config/clients/the-artistry-np.json"), "utf8"),
);

// Load .env.local
try {
  const envText = readFileSync(resolve(root, ".env.local"), "utf8");
  for (const line of envText.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
} catch {
  /* optional if files already on disk */
}

function urlMatchesDomain(url, domain) {
  const target = domain.replace(/^www\./i, "").toLowerCase();
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
    return host === target || host.endsWith(`.${target}`);
  } catch {
    return url.toLowerCase().includes(target);
  }
}

function parsePage(raw) {
  const organicRaw = Array.isArray(raw.organic_results)
    ? raw.organic_results
    : [];
  const organic = organicRaw
    .filter((item) => typeof item.link === "string")
    .map((item) => ({
      position: typeof item.position === "number" ? item.position : 0,
      link: item.link,
    }));

  const localResults = raw.local_results;
  let places = [];
  if (Array.isArray(localResults)) places = localResults;
  else if (localResults?.places) places = localResults.places;

  const params = raw.search_parameters ?? {};
  return {
    organic,
    places,
    q: params.q,
    start: Number(params.start ?? 0),
    location: params.location_requested ?? params.location ?? "",
  };
}

function rankFromPages(pages, domain) {
  const seenUrls = new Set();
  let priorOrganicCount = 0;
  let organicPosition = null;
  let organicUrl = null;
  let localPackPosition = null;
  let checkedDepth = 0;

  const ordered = [...pages].sort((a, b) => a.start - b.start);

  for (let pageIndex = 0; pageIndex < ordered.length; pageIndex++) {
    const page = ordered[pageIndex];
    if (pageIndex === 0) {
      for (const place of page.places) {
        const website = place.links?.website ?? place.link;
        if (website && urlMatchesDomain(website, domain)) {
          localPackPosition =
            typeof place.position === "number"
              ? place.position
              : page.places.indexOf(place) + 1;
          break;
        }
      }
    }

    let uniqueOnThisPage = 0;
    for (const item of page.organic) {
      const normalized = item.link.split("#")[0];
      if (seenUrls.has(normalized)) continue;
      seenUrls.add(normalized);
      uniqueOnThisPage += 1;
      const pagePosition = item.position > 0 ? item.position : uniqueOnThisPage;
      const cumulative = priorOrganicCount + pagePosition;
      checkedDepth = seenUrls.size;
      if (organicPosition == null && urlMatchesDomain(item.link, domain)) {
        organicPosition = cumulative;
        organicUrl = item.link;
      }
    }
    priorOrganicCount += uniqueOnThisPage;
  }

  return {
    organicPosition,
    organicUrl,
    localPackPosition,
    checkedDepth,
  };
}

async function fetchArchive(id, apiKey) {
  const url = `https://serpapi.com/searches/${id}.json?api_key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Archive ${id}: HTTP ${res.status}`);
  return res.json();
}

mkdirSync(archiveDir, { recursive: true });

const idArgs = process.argv.slice(2);
const apiKey = process.env.SERPAPI_KEY;
const pages = [];

// Optional: data/runs/_archive/_searches_index.json as ["id1", "id2", ...]
const indexPath = resolve(archiveDir, "_searches_index.json");
let indexIds = [];
try {
  const indexRaw = JSON.parse(readFileSync(indexPath, "utf8"));
  if (Array.isArray(indexRaw)) {
    indexIds = indexRaw
      .map((item) => {
        if (typeof item === "string") return item.trim();
        if (item && typeof item === "object" && typeof item.id === "string") {
          return item.id.trim();
        }
        return "";
      })
      .filter(Boolean);
  }
} catch {
  /* optional */
}

const fetchIds = [...new Set([...idArgs, ...indexIds])];

// From disk (full SerpApi response JSON dumps; skip _*.json index files)
for (const name of readdirSync(archiveDir)) {
  if (!name.endsWith(".json") || name.startsWith("_")) continue;
  const raw = JSON.parse(readFileSync(resolve(archiveDir, name), "utf8"));
  pages.push(parsePage(raw));
  console.error(`loaded file ${name}`);
}

// From IDs (CLI args and/or _searches_index.json)
for (const id of fetchIds) {
  if (!apiKey) {
    console.error("SERPAPI_KEY required to fetch by id");
    process.exit(1);
  }
  const raw = await fetchArchive(id, apiKey);
  const outPath = resolve(archiveDir, `${id}.json`);
  writeFileSync(outPath, JSON.stringify(raw, null, 2));
  pages.push(parsePage(raw));
  console.error(`fetched archive ${id}`);
}

if (pages.length === 0) {
  console.error(
    "No archive files found. Drop SerpApi JSON into data/runs/_archive/ or pass search IDs.",
  );
  process.exit(1);
}

// Group by keyword
const byKeyword = new Map();
for (const page of pages) {
  if (!page.q) continue;
  if (!byKeyword.has(page.q)) byKeyword.set(page.q, []);
  byKeyword.get(page.q).push(page);
}

const results = [];
for (const keyword of config.keywords) {
  const kwPages = byKeyword.get(keyword);
  if (!kwPages) continue;
  const ranked = rankFromPages(kwPages, config.domain);
  results.push({ keyword, ...ranked });
}

const now = new Date();
const id = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
const out = resolve(root, "data/runs/the-artistry-np", `${id}.json`);
const run = {
  id,
  clientId: "the-artistry-np",
  date: now.toISOString(),
  domain: config.domain,
  location: config.location,
  serpParams: {
    engine: "google",
    location: config.location,
    gl: config.gl ?? "us",
    hl: config.hl ?? "en",
    device: config.device ?? "desktop",
    maxPages: config.maxPages ?? 3,
  },
  status: results.length >= config.keywords.length ? "complete" : "partial",
  apiRequestsUsed: pages.length,
  results,
};

writeFileSync(out, JSON.stringify(run, null, 2));
console.error(`\nWrote ${out}`);
console.error(
  `status=${run.status} keywords=${results.length}/${config.keywords.length} pages=${pages.length}`,
);
console.log(JSON.stringify(run, null, 2));
