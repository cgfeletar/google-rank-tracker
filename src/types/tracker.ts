export type TrackerConfig = {
  domain: string;
  location: string;
  gl: "us" | string;
  hl: "en" | string;
  device: "desktop" | string;
  maxPages: number;
  keywords: string[];
};

export type ClientConfig = TrackerConfig & {
  id: string;
  name: string;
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
  clientId: string;
  date: string;
  domain: string;
  location: string;
  serpParams: {
    engine: "google";
    location: string;
    gl: string;
    hl: string;
    device: string;
    maxPages: number;
  };
  status: RunStatus;
  apiRequestsUsed: number;
  results: Result[];
};
