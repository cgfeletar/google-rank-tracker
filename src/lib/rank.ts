import { fetchSerp } from "@/lib/serp-provider";
import { urlMatchesDomain } from "@/lib/format";
import type { Result, TrackerConfig } from "@/types/tracker";

export const REQUEST_DELAY_MS = 420;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type KeywordProgress = {
  keyword: string;
  index: number;
  total: number;
  result: Result;
  apiRequestsUsed: number;
};

type RankOptions = {
  beforeRequest?: () => Promise<void> | void;
};

/**
 * Rank one keyword: paginate by maxPages (start=0,10,20,…),
 * cumulative organic positions, URL dedupe, stop early when domain found.
 */
export async function rankKeyword(
  keyword: string,
  config: TrackerConfig,
  options: RankOptions = {},
): Promise<{ result: Result; requests: number }> {
  const seenUrls = new Set<string>();
  let priorOrganicCount = 0;
  let organicPosition: number | null = null;
  let organicUrl: string | null = null;
  let localPackPosition: number | null = null;
  let checkedDepth = 0;
  let requests = 0;
  const maxPages = config.maxPages > 0 ? config.maxPages : 3;

  try {
    for (let pageIndex = 0; pageIndex < maxPages; pageIndex++) {
      const start = pageIndex * 10;

      await options.beforeRequest?.();
      const page = await fetchSerp(keyword, config.location, {
        start,
        gl: config.gl,
        hl: config.hl,
        device: config.device,
      });
      requests += 1;

      if (pageIndex === 0) {
        for (const place of page.localPack) {
          const website = place.links?.website ?? place.link;
          if (website && urlMatchesDomain(website, config.domain)) {
            localPackPosition = place.position ?? null;
            break;
          }
        }
      }

      let uniqueOnThisPage = 0;

      for (const item of page.organic) {
        const normalized = item.link.split("#")[0];
        if (seenUrls.has(normalized)) {
          continue;
        }
        seenUrls.add(normalized);
        uniqueOnThisPage += 1;

        const pagePosition =
          item.position > 0 ? item.position : uniqueOnThisPage;
        // cumulative = organic results on prior pages + position on this page
        const cumulative = priorOrganicCount + pagePosition;
        checkedDepth = seenUrls.size;

        if (
          organicPosition == null &&
          urlMatchesDomain(item.link, config.domain)
        ) {
          organicPosition = cumulative;
          organicUrl = item.link;
        }
      }

      priorOrganicCount += uniqueOnThisPage;

      if (organicPosition != null) break;
      if (page.organic.length === 0) break;
    }

    return {
      result: {
        keyword,
        organicPosition,
        organicUrl,
        localPackPosition,
        checkedDepth,
      },
      requests,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      result: {
        keyword,
        organicPosition: null,
        organicUrl: null,
        localPackPosition: null,
        checkedDepth,
        error: message,
      },
      requests,
    };
  }
}

export type RunTrackerOptions = {
  onKeyword?: (progress: KeywordProgress) => void;
  /** Keywords already finished — skip without spending API credits. */
  existingResults?: Result[];
  /** Starting request counter when resuming a partial run. */
  startingApiRequests?: number;
};

export async function runTracker(
  config: TrackerConfig,
  options: RunTrackerOptions = {},
): Promise<{ results: Result[]; apiRequestsUsed: number }> {
  const existingByKeyword = new Map(
    (options.existingResults ?? []).map((r) => [r.keyword, r]),
  );
  const results: Result[] = [];
  let apiRequestsUsed = options.startingApiRequests ?? 0;
  let isFirstRequest = true;
  const total = config.keywords.length;

  for (let i = 0; i < config.keywords.length; i++) {
    const keyword = config.keywords[i];
    const existing = existingByKeyword.get(keyword);
    if (existing) {
      results.push(existing);
      onKeywordSafe(options.onKeyword, {
        keyword,
        index: i + 1,
        total,
        result: existing,
        apiRequestsUsed,
      });
      continue;
    }

    const { result, requests } = await rankKeyword(keyword, config, {
      beforeRequest: async () => {
        if (!isFirstRequest) {
          await sleep(REQUEST_DELAY_MS);
        }
        isFirstRequest = false;
      },
    });
    apiRequestsUsed += requests;
    results.push(result);
    onKeywordSafe(options.onKeyword, {
      keyword,
      index: i + 1,
      total,
      result,
      apiRequestsUsed,
    });
  }

  return { results, apiRequestsUsed };
}

function onKeywordSafe(
  cb: RunTrackerOptions["onKeyword"],
  progress: KeywordProgress,
) {
  cb?.(progress);
}
