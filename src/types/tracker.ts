export type TrackerConfig = {
  domain: string;
  location: string;
  gl: "us" | string;
  hl: "en" | string;
  device: "desktop" | string;
  maxPages: number;
  keywords: string[];
};

/** Exact SerpApi query params used for a request. */
export type SerpQueryParams = {
  engine: "google";
  q: string;
  location: string;
  gl: string;
  hl: string;
  device: string;
  start: number;
  api_key: string;
};

export type SerpOrganicResult = {
  position: number;
  link: string;
  title?: string;
};

export type SerpLocalPlace = {
  position?: number;
  title?: string;
  link?: string;
  links?: { website?: string };
};

export type SerpResult = {
  organic: SerpOrganicResult[];
  localPack: SerpLocalPlace[];
  /** Full parameter set used for this request (api_key redacted) */
  params: Omit<SerpQueryParams, "api_key"> & { api_key: "[redacted]" };
  raw: unknown;
};

export type Result = {
  keyword: string;
  organicPosition: number | null;
  organicUrl: string | null;
  localPackPosition: number | null;
  checkedDepth: number;
  error?: string;
};

export type RunStatus = "partial" | "complete";

export type Run = {
  id: string;
  date: string;
  domain: string;
  location: string;
  /** Full pinned parameter set for this run (q and start vary per request) */
  serpParams: {
    engine: "google";
    location: string;
    gl: string;
    hl: string;
    device: string;
    maxPages: number;
  };
  /** partial = checkpoint mid-run; complete = finished all keywords */
  status: RunStatus;
  apiRequestsUsed: number;
  results: Result[];
};
