"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import type { Result, Run } from "@/types/tracker";
import { formatOrganicPosition, urlToPath } from "@/lib/format";

type ConfigResponse = {
  client?: { id: string; name: string };
  domain: string;
  location: string;
  gl: string;
  hl: string;
  device: string;
  maxPages: number;
  keywords: string[];
  estimatedMaxRequests: number;
  freeTierMonthly: number;
};

type RunSummary = {
  id: string;
  date: string;
  domain: string;
  location: string;
  apiRequestsUsed: number;
  keywordCount: number;
  status?: "partial" | "complete";
};

type Tab = "run" | "latest" | "compare";

type ProgressState = {
  index: number;
  total: number;
  keyword: string;
  apiRequestsUsed: number;
};

function formatRunDate(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(d);
}

function formatRunDay(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "long",
  }).format(new Date(iso));
}

function changeLabel(
  newer: number | null,
  older: number | null,
): { text: string; kind: "up" | "down" | "same" | "new" } {
  if (newer == null && older == null) {
    return { text: "—", kind: "same" };
  }
  if (newer != null && older == null) {
    return { text: "New", kind: "new" };
  }
  if (newer == null && older != null) {
    return { text: "Lost", kind: "down" };
  }
  const delta = (older as number) - (newer as number);
  if (delta > 0) {
    return { text: `↑ +${delta}`, kind: "up" };
  }
  if (delta < 0) {
    return { text: `↓ ${delta}`, kind: "down" };
  }
  return { text: "→ 0", kind: "same" };
}

export default function ClientTrackerPage() {
  const params = useParams<{ id: string }>();
  const clientId = params.id;
  const base = `/api/clients/${clientId}`;

  const [tab, setTab] = useState<Tab>("run");
  const [clientName, setClientName] = useState<string>("");
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [latest, setLatest] = useState<Run | null>(null);
  const [summaries, setSummaries] = useState<RunSummary[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [compareA, setCompareA] = useState("");
  const [compareB, setCompareB] = useState("");
  const [runA, setRunA] = useState<Run | null>(null);
  const [runB, setRunB] = useState<Run | null>(null);

  const refreshMeta = useCallback(async () => {
    const [configRes, runsRes, latestRes] = await Promise.all([
      fetch(base),
      fetch(`${base}/runs`),
      fetch(`${base}/runs?latest=1`),
    ]);
    if (configRes.ok) {
      const cfg = (await configRes.json()) as ConfigResponse;
      setConfig(cfg);
      setClientName(cfg.client?.name ?? "");
    }
    if (runsRes.ok) {
      const data = (await runsRes.json()) as { runs: RunSummary[] };
      setSummaries(data.runs);
      setCompareA((prev) => prev || (data.runs[0]?.id ?? ""));
      setCompareB((prev) => prev || (data.runs[1]?.id ?? ""));
    }
    if (latestRes.ok) {
      const data = (await latestRes.json()) as { run: Run | null };
      setLatest(data.run);
    }
  }, [base]);

  useEffect(() => {
    void refreshMeta();
  }, [refreshMeta]);

  useEffect(() => {
    let cancelled = false;
    async function loadCompare() {
      if (!compareA && !compareB) {
        setRunA(null);
        setRunB(null);
        return;
      }
      const [aRes, bRes] = await Promise.all([
        compareA ? fetch(`${base}/runs/${compareA}`) : null,
        compareB ? fetch(`${base}/runs/${compareB}`) : null,
      ]);
      if (cancelled) return;
      if (aRes?.ok) {
        const data = (await aRes.json()) as { run: Run };
        setRunA(data.run);
      } else {
        setRunA(null);
      }
      if (bRes?.ok) {
        const data = (await bRes.json()) as { run: Run };
        setRunB(data.run);
      } else {
        setRunB(null);
      }
    }
    void loadCompare();
    return () => {
      cancelled = true;
    };
  }, [compareA, compareB, base]);

  const partialRun = useMemo(() => {
    const fromSummaries = summaries.find((s) => s.status === "partial");
    if (fromSummaries) return fromSummaries;
    if (latest?.status === "partial") {
      return {
        id: latest.id,
        date: latest.date,
        domain: latest.domain,
        location: latest.location,
        apiRequestsUsed: latest.apiRequestsUsed,
        keywordCount: latest.results.length,
        status: "partial" as const,
      };
    }
    return null;
  }, [summaries, latest]);

  const startRun = async (resumeId?: string) => {
    setRunning(true);
    setRunError(null);
    setProgress(null);
    setTab("run");

    try {
      const url = resumeId
        ? `${base}/runs?resume=${encodeURIComponent(resumeId)}`
        : `${base}/runs`;
      const response = await fetch(url, { method: "POST" });
      if (!response.ok || !response.body) {
        throw new Error(`Run failed to start (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";

        for (const chunk of chunks) {
          const line = chunk.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          const payload = JSON.parse(line.slice(6)) as {
            type: string;
            index?: number;
            total?: number;
            keyword?: string;
            apiRequestsUsed?: number;
            message?: string;
            run?: Run;
          };

          if (payload.type === "keyword" && payload.index && payload.total) {
            setProgress({
              index: payload.index,
              total: payload.total,
              keyword: payload.keyword ?? "",
              apiRequestsUsed: payload.apiRequestsUsed ?? 0,
            });
          }
          if (payload.type === "done" && payload.run) {
            setLatest(payload.run);
            setProgress({
              index: payload.run.results.length,
              total: payload.run.results.length,
              keyword: "complete",
              apiRequestsUsed: payload.run.apiRequestsUsed,
            });
            await refreshMeta();
            setTab("latest");
          }
          if (payload.type === "error") {
            setRunError(payload.message ?? "Run failed");
          }
        }
      }
    } catch (err) {
      setRunError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  };

  const compareRows = useMemo(() => {
    if (!runA || !runB) return [];
    const keywords = Array.from(
      new Set([
        ...runA.results.map((r) => r.keyword),
        ...runB.results.map((r) => r.keyword),
      ]),
    );
    const mapA = new Map(runA.results.map((r) => [r.keyword, r]));
    const mapB = new Map(runB.results.map((r) => [r.keyword, r]));

    const aIsNewer = new Date(runA.date) >= new Date(runB.date);
    const newer = aIsNewer ? mapA : mapB;
    const older = aIsNewer ? mapB : mapA;

    return keywords.map((keyword) => {
      const n = newer.get(keyword);
      const o = older.get(keyword);
      return {
        keyword,
        olderPos: o?.organicPosition ?? null,
        newerPos: n?.organicPosition ?? null,
        change: changeLabel(
          n?.organicPosition ?? null,
          o?.organicPosition ?? null,
        ),
        checkedDepth: n?.checkedDepth ?? o?.checkedDepth ?? 0,
      };
    });
  }, [runA, runB]);

  const compareSummary = useMemo(() => {
    if (!runA || !runB || compareRows.length === 0) return null;

    const aIsNewer = new Date(runA.date) >= new Date(runB.date);
    const newerDate = aIsNewer ? runA.date : runB.date;
    const olderDate = aIsNewer ? runB.date : runA.date;

    const rankedNewer = compareRows
      .map((r) => r.newerPos)
      .filter((p): p is number => p != null);
    const bestRank =
      rankedNewer.length > 0 ? Math.min(...rankedNewer) : null;
    const avgRank =
      rankedNewer.length > 0
        ? rankedNewer.reduce((sum, p) => sum + p, 0) / rankedNewer.length
        : null;

    const paired = compareRows.filter(
      (r) => r.olderPos != null && r.newerPos != null,
    );
    const deltas = paired.map(
      (r) => (r.olderPos as number) - (r.newerPos as number),
    );
    const avgMove =
      deltas.length > 0
        ? deltas.reduce((sum, d) => sum + d, 0) / deltas.length
        : null;
    const pctMoves = paired
      .filter((r) => (r.olderPos as number) > 0)
      .map(
        (r) =>
          (((r.olderPos as number) - (r.newerPos as number)) /
            (r.olderPos as number)) *
          100,
      );
    const avgPctMove =
      pctMoves.length > 0
        ? pctMoves.reduce((sum, p) => sum + p, 0) / pctMoves.length
        : null;

    const improved = compareRows.filter((r) => r.change.kind === "up").length;
    const declined = compareRows.filter((r) => r.change.kind === "down").length;
    const unchanged = compareRows.filter(
      (r) => r.change.kind === "same",
    ).length;

    return {
      newerDate,
      olderDate,
      bestRank,
      avgRank,
      avgMove,
      avgPctMove,
      rankedCount: rankedNewer.length,
      total: compareRows.length,
      improved,
      declined,
      unchanged,
      pairedCount: paired.length,
    };
  }, [runA, runB, compareRows]);

  const metaDate = latest?.date ? formatRunDate(latest.date) : "No run yet";
  const metaLocation = config?.location ?? "—";

  return (
    <main className="page-shell enter">
      <header
        style={{
          display: "grid",
          gap: "var(--space-stack-prose)",
          marginBottom: "var(--space-stack-l)",
        }}
      >
        <p className="eyebrow">
          <Link href="/" style={{ textDecoration: "none" }}>
            Lumanate Strategies
          </Link>
          {clientName ? ` · ${clientName}` : ""}
        </p>
        <h1 className="display-l">
          Local rank <em>tracker</em>
        </h1>
        <p className="lede">
          Dated Google snapshots for {clientName || "this client"}. Organic
          results and the Google Maps listing respond to different work.
          Comparisons stay within this client&apos;s keyword set.
        </p>
        <div
          className="tile"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "var(--space-stack-m)",
          }}
        >
          <div>
            <p className="eyebrow">Date</p>
            <p className="body-copy" style={{ maxWidth: "none" }}>
              {running && progress
                ? `In progress · ${formatRunDate(new Date().toISOString())}`
                : metaDate}
            </p>
          </div>
          <div>
            <p className="eyebrow">Location</p>
            <p className="body-copy" style={{ maxWidth: "none" }}>
              {metaLocation}
            </p>
          </div>
          <div>
            <p className="eyebrow">Domain</p>
            <p className="body-copy" style={{ maxWidth: "none" }}>
              {config?.domain ?? "—"}
            </p>
          </div>
        </div>
      </header>

      <nav
        className="nav-tabs"
        aria-label="Views"
        style={{ marginBottom: "var(--space-stack-m)" }}
      >
        <button
          type="button"
          className="nav-tab"
          aria-current={tab === "run" ? "page" : undefined}
          onClick={() => setTab("run")}
        >
          Run a check
        </button>
        <button
          type="button"
          className="nav-tab"
          aria-current={tab === "latest" ? "page" : undefined}
          onClick={() => setTab("latest")}
        >
          Latest results
        </button>
        <button
          type="button"
          className="nav-tab"
          aria-current={tab === "compare" ? "page" : undefined}
          onClick={() => setTab("compare")}
        >
          Compare
        </button>
      </nav>

      <hr className="rule" style={{ marginBottom: "var(--space-stack-m)" }} />

      {tab === "run" && (
        <section
          className="card"
          style={{ display: "grid", gap: "var(--space-stack-m)" }}
        >
          <div>
            <h2 className="display-m">
              Run a <em>check</em>
            </h2>
            <p
              className="body-copy"
              style={{ marginTop: "var(--space-stack-s)" }}
            >
              Each keyword may use up to {config?.maxPages ?? 3} API requests.
              The free tier is {config?.freeTierMonthly ?? 250} requests per
              month.
            </p>
          </div>

          {config && (
            <div
              className="tile"
              style={{ display: "grid", gap: "var(--space-stack-s)" }}
            >
              <p className="eyebrow">Current config</p>
              <p className="body-copy" style={{ maxWidth: "none" }}>
                {config.keywords.length} keywords · {config.maxPages} pages ·
                {config.location} · estimated cost up to{" "}
                {config.estimatedMaxRequests} requests
              </p>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: "var(--space-stack-m)",
                  maxWidth: "var(--measure-body)",
                }}
              >
                {config.keywords.map((kw) => (
                  <li key={kw}>{kw}</li>
                ))}
              </ul>
            </div>
          )}

          {partialRun && !running && (
            <div
              className="tile"
              style={{ display: "grid", gap: "var(--space-stack-s)" }}
            >
              <p className="eyebrow">Incomplete run</p>
              <p className="body-copy" style={{ maxWidth: "none" }}>
                {partialRun.id} saved {partialRun.keywordCount} keywords &{" "}
                {partialRun.apiRequestsUsed} API requests. Continue to finish
                the rest without redoing completed keywords.
              </p>
            </div>
          )}

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "var(--space-stack-prose)",
              alignItems: "center",
            }}
          >
            <button
              type="button"
              className="btn-run"
              disabled={running || !config}
              onClick={() => void startRun()}
            >
              {running ? "Running" : "Run"}
            </button>
            {partialRun && (
              <button
                type="button"
                className="btn-run"
                disabled={running || !config}
                onClick={() => void startRun(partialRun.id)}
              >
                Continue incomplete run
              </button>
            )}
            {running && progress && (
              <p className="body-copy" style={{ maxWidth: "none", margin: 0 }}>
                Checking {progress.index} of {progress.total}.
                {progress.keyword !== "complete"
                  ? ` Now: ${progress.keyword}.`
                  : ""}{" "}
                API requests used: {progress.apiRequestsUsed}.
              </p>
            )}
            {!running && progress?.keyword === "complete" && (
              <p className="body-copy" style={{ maxWidth: "none", margin: 0 }}>
                Last run used {progress.apiRequestsUsed} API requests.
              </p>
            )}
          </div>

          {runError && (
            <p className="body-copy" style={{ color: "var(--color-clay)" }}>
              {runError}
            </p>
          )}
        </section>
      )}

      {tab === "latest" && (
        <section
          className="card"
          style={{ display: "grid", gap: "var(--space-stack-m)" }}
        >
          <div>
            <h2 className="display-m">
              Latest <em>results</em>
            </h2>
            <p
              className="body-copy"
              style={{ marginTop: "var(--space-stack-s)" }}
            >
              Organic position is the blue-link list. Google Maps listing is the
              map pack of up to three local businesses.
            </p>
          </div>

          {!latest ? (
            <p className="body-copy">No runs stored yet. Run a check first.</p>
          ) : (
            <>
              <div
                className="tile"
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "var(--space-stack-m)",
                }}
              >
                <div>
                  <p className="eyebrow">Run</p>
                  <p className="body-copy" style={{ maxWidth: "none" }}>
                    {formatRunDate(latest.date)}
                  </p>
                </div>
                <div>
                  <p className="eyebrow">Location</p>
                  <p className="body-copy" style={{ maxWidth: "none" }}>
                    {latest.location}
                  </p>
                </div>
                <div>
                  <p className="eyebrow">API requests</p>
                  <p className="numeral">{latest.apiRequestsUsed}</p>
                </div>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Keyword</th>
                      <th>Organic position</th>
                      <th>Ranking page</th>
                      <th>Google Maps listing</th>
                    </tr>
                  </thead>
                  <tbody>
                    {latest.results.map((row) => (
                      <ResultRow key={row.keyword} row={row} />
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {tab === "compare" && (
        <section
          className="card"
          style={{ display: "grid", gap: "var(--space-stack-m)" }}
        >
          <div>
            <h2 className="display-m">
              Compare <em>runs</em>
            </h2>
            <p
              className="body-copy"
              style={{ marginTop: "var(--space-stack-s)" }}
            >
              Improvements use an up arrow & a signed gain. Declines use a down
              arrow & a signed loss. Color alone is not the signal.
            </p>
          </div>

          {summaries.length < 2 ? (
            <p className="body-copy">
              Store at least two runs before comparing.
            </p>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "var(--space-stack-prose)",
                }}
              >
                <label style={{ display: "grid", gap: "var(--space-stack-s)" }}>
                  <span className="eyebrow">Run A</span>
                  <select
                    className="select-field"
                    value={compareA}
                    onChange={(e) => setCompareA(e.target.value)}
                  >
                    {summaries.map((s) => (
                      <option key={s.id} value={s.id}>
                        {formatRunDate(s.date)}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={{ display: "grid", gap: "var(--space-stack-s)" }}>
                  <span className="eyebrow">Run B</span>
                  <select
                    className="select-field"
                    value={compareB}
                    onChange={(e) => setCompareB(e.target.value)}
                  >
                    {summaries.map((s) => (
                      <option key={s.id} value={s.id}>
                        {formatRunDate(s.date)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {runA && runB && compareSummary && (
                <div
                  className="tile compare-snapshot"
                  style={{
                    display: "grid",
                    gap: "var(--space-stack-m)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "var(--space-stack-m)",
                      justifyContent: "space-between",
                    }}
                  >
                    <div>
                      <p className="eyebrow">Snapshot</p>
                      <p className="display-m" style={{ margin: 0 }}>
                        {clientName || "Client"} <em>compare</em>
                      </p>
                    </div>
                    <div>
                      <p className="eyebrow">Period</p>
                      <p className="body-copy" style={{ maxWidth: "none" }}>
                        {formatRunDay(compareSummary.olderDate)} →{" "}
                        {formatRunDay(compareSummary.newerDate)}
                      </p>
                    </div>
                  </div>

                  <hr className="rule" />

                  <div className="compare-metrics">
                    <div>
                      <p className="eyebrow">Best rank</p>
                      <p className="numeral">
                        {compareSummary.bestRank != null
                          ? compareSummary.bestRank
                          : "—"}
                      </p>
                      <p className="body-copy" style={{ maxWidth: "none" }}>
                        Strongest organic position now
                      </p>
                    </div>
                    <div>
                      <p className="eyebrow">Average rank</p>
                      <p className="numeral">
                        {compareSummary.avgRank != null
                          ? compareSummary.avgRank.toFixed(1)
                          : "—"}
                      </p>
                      <p className="body-copy" style={{ maxWidth: "none" }}>
                        Across {compareSummary.rankedCount} of{" "}
                        {compareSummary.total} ranking keywords
                      </p>
                    </div>
                    <div>
                      <p className="eyebrow">Average move</p>
                      <p
                        className={`numeral ${
                          compareSummary.avgMove == null
                            ? "change-same"
                            : compareSummary.avgMove > 0
                              ? "change-up"
                              : compareSummary.avgMove < 0
                                ? "change-down"
                                : "change-same"
                        }`}
                      >
                        {compareSummary.avgMove == null
                          ? "—"
                          : compareSummary.avgMove > 0
                            ? `↑ +${compareSummary.avgMove.toFixed(1)}`
                            : compareSummary.avgMove < 0
                              ? `↓ ${compareSummary.avgMove.toFixed(1)}`
                              : "→ 0"}
                      </p>
                      <p className="body-copy" style={{ maxWidth: "none" }}>
                        {compareSummary.avgPctMove == null
                          ? "Needs paired ranks in both runs"
                          : `${compareSummary.avgPctMove > 0 ? "+" : ""}${compareSummary.avgPctMove.toFixed(0)}% vs prior position · ${compareSummary.pairedCount} paired`}
                      </p>
                    </div>
                    <div>
                      <p className="eyebrow">Improved</p>
                      <p className="numeral change-up">
                        {compareSummary.improved}
                      </p>
                      <p className="body-copy" style={{ maxWidth: "none" }}>
                        <span className="change-down">
                          {compareSummary.declined} declined
                        </span>
                        {" · "}
                        {compareSummary.unchanged} unchanged
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {runA && runB && (
                <div
                  className="tile"
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "var(--space-stack-m)",
                  }}
                >
                  <div>
                    <p className="eyebrow">Newer run</p>
                    <p className="body-copy" style={{ maxWidth: "none" }}>
                      {formatRunDate(
                        new Date(runA.date) >= new Date(runB.date)
                          ? runA.date
                          : runB.date,
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="eyebrow">Older run</p>
                    <p className="body-copy" style={{ maxWidth: "none" }}>
                      {formatRunDate(
                        new Date(runA.date) >= new Date(runB.date)
                          ? runB.date
                          : runA.date,
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="eyebrow">Location</p>
                    <p className="body-copy" style={{ maxWidth: "none" }}>
                      {runA.location}
                    </p>
                  </div>
                </div>
              )}

              {runA && runB && (
                <div style={{ overflowX: "auto" }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Keyword</th>
                        <th>Older position</th>
                        <th>Newer position</th>
                        <th>Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      {compareRows.map((row) => {
                        const kindClass =
                          row.change.kind === "up"
                            ? "change-up"
                            : row.change.kind === "down"
                              ? "change-down"
                              : "change-same";
                        return (
                          <tr key={row.keyword}>
                            <td>{row.keyword}</td>
                            <td>
                              {formatOrganicPosition(
                                row.olderPos,
                                row.checkedDepth,
                              )}
                            </td>
                            <td>
                              {formatOrganicPosition(
                                row.newerPos,
                                row.checkedDepth,
                              )}
                            </td>
                            <td className={kindClass}>{row.change.text}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}

function ResultRow({ row }: { row: Result }) {
  return (
    <tr>
      <td>
        {row.keyword}
        {row.error ? (
          <div
            style={{
              color: "var(--color-clay)",
              marginTop: "var(--space-stack-s)",
            }}
          >
            Error: {row.error}
          </div>
        ) : null}
      </td>
      <td>
        {row.organicPosition != null ? (
          <span className="numeral">{row.organicPosition}</span>
        ) : (
          formatOrganicPosition(null, row.checkedDepth)
        )}
      </td>
      <td>{row.organicUrl ? urlToPath(row.organicUrl) : "—"}</td>
      <td>
        {row.localPackPosition != null
          ? row.localPackPosition
          : "Not in Maps listing"}
      </td>
    </tr>
  );
}
