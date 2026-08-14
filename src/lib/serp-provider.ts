import type { SerpQueryParams, SerpResult } from "@/types/tracker";

const SERPAPI_ENDPOINT = "https://serpapi.com/search";

export type FetchSerpOptions = {
  /** Pagination offset. Only multiples of 10 (0, 10, 20, …). Defaults to 0. */
  start?: number;
  gl?: string;
  hl?: string;
  device?: string;
};

/**
 * Single SerpApi adapter. Everything else imports only this function.
 * All query parameters are pinned explicitly — never rely on API defaults.
 */
export async function fetchSerp(
  keyword: string,
  location: string,
  options: FetchSerpOptions = {},
): Promise<SerpResult> {
  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey) {
    throw new Error("SERPAPI_KEY is not set in environment");
  }

  const start = options.start ?? 0;
  if (start % 10 !== 0 || start < 0) {
    throw new Error(`Invalid start offset ${start}; use multiples of 10 only`);
  }

  const params: SerpQueryParams = {
    engine: "google",
    q: keyword,
    location,
    gl: options.gl ?? "us",
    hl: options.hl ?? "en",
    device: options.device ?? "desktop",
    start,
    api_key: apiKey,
  };

  const url = new URL(SERPAPI_ENDPOINT);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }

  const response = await fetch(url.toString());
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`SerpApi HTTP ${response.status}: ${body}`);
  }

  const raw = (await response.json()) as Record<string, unknown>;

  if (raw.error && typeof raw.error === "string") {
    throw new Error(`SerpApi error: ${raw.error}`);
  }

  const organicRaw = Array.isArray(raw.organic_results)
    ? (raw.organic_results as Record<string, unknown>[])
    : [];

  const organic = organicRaw
    .filter((item) => typeof item.link === "string")
    .map((item) => ({
      position: typeof item.position === "number" ? item.position : 0,
      link: item.link as string,
      title: typeof item.title === "string" ? item.title : undefined,
    }));

  const localResults = raw.local_results as
    | { places?: Record<string, unknown>[] }
    | Record<string, unknown>[]
    | undefined;

  let places: Record<string, unknown>[] = [];
  if (Array.isArray(localResults)) {
    places = localResults;
  } else if (localResults && Array.isArray(localResults.places)) {
    places = localResults.places;
  }

  const localPack = places.map((place, index) => ({
    position:
      typeof place.position === "number" ? place.position : index + 1,
    title: typeof place.title === "string" ? place.title : undefined,
    link: typeof place.link === "string" ? place.link : undefined,
    links:
      place.links && typeof place.links === "object"
        ? (place.links as { website?: string })
        : undefined,
  }));

  return {
    organic,
    localPack,
    params: {
      engine: params.engine,
      q: params.q,
      location: params.location,
      gl: params.gl,
      hl: params.hl,
      device: params.device,
      start: params.start,
      api_key: "[redacted]",
    },
    raw,
  };
}
