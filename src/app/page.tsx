"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type ClientSummary = {
  id: string;
  name: string;
  domain: string;
  location: string;
  keywordCount: number;
  runCount: number;
  latestRunDate: string | null;
  latestApiRequests: number | null;
};

function formatRunDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

export default function DashboardPage() {
  const router = useRouter();
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [location, setLocation] = useState("");
  const [keywordsText, setKeywordsText] = useState("");

  const refresh = useCallback(async () => {
    const res = await fetch("/api/clients");
    if (!res.ok) {
      setError("Could not load clients.");
      return;
    }
    const data = (await res.json()) as { clients: ClientSummary[] };
    setClients(data.clients);
    setError(null);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          domain,
          location,
          keywords: keywordsText,
        }),
      });
      const data = (await res.json()) as {
        client?: { id: string };
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not create client.");
        return;
      }
      if (data.client?.id) {
        router.push(`/clients/${data.client.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="page-shell enter">
      <header
        style={{
          display: "grid",
          gap: "var(--space-stack-prose)",
          marginBottom: "var(--space-stack-l)",
        }}
      >
        <p className="eyebrow">Lumanate Strategies</p>
        <h1 className="display-l">
          Client <em>rank</em> dashboard
        </h1>
        <p className="lede">
          Each tile is one client. Open a client to run checks & compare results
          for that keyword set alone.
        </p>
      </header>

      <section
        style={{
          display: "grid",
          gap: "var(--space-stack-m)",
          gridTemplateColumns:
            "repeat(auto-fill, minmax(min(100%, calc(var(--width-page) / 3.5)), 1fr))",
          marginBottom: "var(--space-stack-l)",
        }}
      >
        {clients.map((client) => (
          <Link
            key={client.id}
            href={`/clients/${client.id}`}
            className="card"
            style={{
              textDecoration: "none",
              color: "inherit",
              display: "grid",
              gap: "var(--space-stack-s)",
              transition: "border-color var(--dur-fast) var(--ease-out)",
            }}
          >
            <p className="eyebrow">Client</p>
            <h2 className="display-m" style={{ margin: 0 }}>
              {client.name}
            </h2>
            <p className="body-copy" style={{ maxWidth: "none", margin: 0 }}>
              {client.domain}
            </p>
            <p className="body-copy" style={{ maxWidth: "none", margin: 0 }}>
              {client.location}
            </p>
            <hr className="rule" />
            <p className="body-copy" style={{ maxWidth: "none", margin: 0 }}>
              {client.keywordCount} keywords · {client.runCount} runs
              {client.latestRunDate
                ? ` · latest ${formatRunDate(client.latestRunDate)}`
                : " · no runs yet"}
            </p>
          </Link>
        ))}

        <button
          type="button"
          className="card"
          onClick={() => setAdding((v) => !v)}
          style={{
            textAlign: "left",
            cursor: "pointer",
            display: "grid",
            gap: "var(--space-stack-s)",
            alignContent: "start",
          }}
        >
          <p className="eyebrow">New</p>
          <h2 className="display-m" style={{ margin: 0 }}>
            Add a <em>client</em>
          </h2>
          <p className="body-copy" style={{ maxWidth: "none", margin: 0 }}>
            Create a separate tracker with its own domain, location & keywords.
          </p>
        </button>
      </section>

      {adding && (
        <section
          className="card"
          style={{ display: "grid", gap: "var(--space-stack-m)" }}
        >
          <div>
            <h2 className="display-m">
              New <em>client</em>
            </h2>
            <p
              className="body-copy"
              style={{ marginTop: "var(--space-stack-s)" }}
            >
              gl, hl, device & max pages stay at the shared defaults (us / en /
              desktop / 10).
            </p>
          </div>

          <form
            onSubmit={(e) => void onSubmit(e)}
            style={{ display: "grid", gap: "var(--space-stack-prose)" }}
          >
            <label style={{ display: "grid", gap: "var(--space-stack-s)" }}>
              <span className="eyebrow">Client name</span>
              <input
                className="select-field"
                style={{ width: "100%" }}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="The Artistry NP"
                required
              />
            </label>
            <label style={{ display: "grid", gap: "var(--space-stack-s)" }}>
              <span className="eyebrow">Domain</span>
              <input
                className="select-field"
                style={{ width: "100%" }}
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="example.com"
                required
              />
            </label>
            <label style={{ display: "grid", gap: "var(--space-stack-s)" }}>
              <span className="eyebrow">Location</span>
              <input
                className="select-field"
                style={{ width: "100%" }}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Portland, Oregon, United States"
                required
              />
            </label>
            <label style={{ display: "grid", gap: "var(--space-stack-s)" }}>
              <span className="eyebrow">Keywords</span>
              <textarea
                className="select-field"
                style={{
                  width: "100%",
                  minHeight: "calc(var(--space-stack-l) * 3)",
                  resize: "vertical",
                  fontFamily: "var(--font-body)",
                }}
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                placeholder={"one keyword per line\nor comma-separated"}
                required
              />
            </label>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "var(--space-stack-prose)",
                alignItems: "center",
              }}
            >
              <button type="submit" className="btn-run" disabled={saving}>
                {saving ? "Saving" : "Create client"}
              </button>
              <button
                type="button"
                className="nav-tab"
                onClick={() => setAdding(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {error && (
        <p
          className="body-copy"
          style={{ color: "var(--color-clay)", marginTop: "var(--space-stack-m)" }}
        >
          {error}
        </p>
      )}
    </main>
  );
}
