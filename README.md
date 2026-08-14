# Google Rank Tracker

Local-only Next.js app for dated Google rank snapshots via SerpApi. Multi-client.

## Setup

1. Put your key in `.env.local`:

```
SERPAPI_KEY=your_key
```

2. Clients live in `config/clients/{id}.json`. The Artistry NP is already there.

3. Run:

```
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the dashboard. Open a client tile to run checks & compare.

Snapshots write to `data/runs/{clientId}/YYYY-MM-DD-HHmm.json`.
