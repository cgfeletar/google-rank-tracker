# Google Rank Tracker

Local-only Next.js app for dated Google rank snapshots via SerpApi.

## Setup

1. Put your key in `.env.local`:

```
SERPAPI_KEY=your_key
```

2. Edit `config/tracker.json` (domain, location, keywords, maxPages, gl/hl/device).

3. Run:

```
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Snapshots write to `data/runs/YYYY-MM-DD-HHmm.json`.

## Verify SerpApi

```
node scripts/verify-serp.mjs
```
