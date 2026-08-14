/**
 * Step 2 verification: one hardcoded keyword against SerpApi.
 * Prints the raw JSON response, then a short parsed summary.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

const envPath = resolve(root, ".env.local");
try {
  const envText = readFileSync(envPath, "utf8");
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
  console.error("Missing .env.local — add SERPAPI_KEY=… and re-run.");
  process.exit(1);
}

const config = JSON.parse(
  readFileSync(resolve(root, "config/clients/the-artistry-np.json"), "utf8"),
);

const KEYWORD = "botox portland";
const location = config.location;
const domain = config.domain;
const apiKey = process.env.SERPAPI_KEY;

if (!apiKey) {
  console.error("SERPAPI_KEY missing from .env.local");
  process.exit(1);
}

const params = {
  engine: "google",
  q: KEYWORD,
  location,
  gl: config.gl ?? "us",
  hl: config.hl ?? "en",
  device: config.device ?? "desktop",
  start: "0",
  api_key: apiKey,
};

const url = new URL("https://serpapi.com/search");
for (const [k, v] of Object.entries(params)) {
  url.searchParams.set(k, v);
}

console.error("Requesting SerpApi…");
console.error(
  JSON.stringify(
    { ...params, api_key: "[redacted]", keyword: KEYWORD, domain },
    null,
    2,
  ),
);

const response = await fetch(url.toString());
const text = await response.text();

if (!response.ok) {
  console.error(`HTTP ${response.status}`);
  console.error(text);
  process.exit(1);
}

const raw = JSON.parse(text);

const outPath = resolve(root, "data/runs/_verify-raw-response.json");
writeFileSync(outPath, JSON.stringify(raw, null, 2));
console.error(`\nWrote raw response to ${outPath}\n`);

console.log(JSON.stringify(raw, null, 2));

const organic = Array.isArray(raw.organic_results) ? raw.organic_results : [];
const localResults = raw.local_results;
const places = Array.isArray(localResults)
  ? localResults
  : (localResults?.places ?? []);

console.error("\n——— Parsed summary ———");
console.error(`Organic results on page: ${organic.length}`);
organic.forEach((r, i) => {
  const match = typeof r.link === "string" && r.link.includes(domain);
  console.error(
    `  [${r.position ?? i + 1}] ${match ? "← TARGET " : ""}${r.link}`,
  );
});

console.error(`\nLocal pack places: ${places.length}`);
places.forEach((p, i) => {
  const website = p.links?.website ?? p.link ?? "(no website)";
  const match = typeof website === "string" && website.includes(domain);
  console.error(
    `  [${p.position ?? i + 1}] ${match ? "← TARGET " : ""}${p.title ?? "(no title)"} — ${website}`,
  );
});

const organicHit = organic.find(
  (r) => typeof r.link === "string" && r.link.includes(domain),
);
const localHitIndex = places.findIndex((p) => {
  const website = p.links?.website ?? p.link ?? "";
  return typeof website === "string" && website.includes(domain);
});

console.error("\n——— Target match ———");
console.error(
  `organicPosition: ${organicHit ? organicHit.position : null}`,
);
console.error(`organicUrl: ${organicHit ? organicHit.link : null}`);
console.error(
  `localPackPosition: ${localHitIndex >= 0 ? (places[localHitIndex].position ?? localHitIndex + 1) : null}`,
);
