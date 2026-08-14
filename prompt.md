Build a local rank tracking tool. Next.js 15 App Router, TypeScript, Tailwind v4. Runs locally only — no deployment, no auth, single user.

What it does

Reads a list of keywords and a business location, queries the SerpApi Google Search API for each, and records where a target domain ranks. Stores each run as a dated snapshot so runs can be compared over time.

Data model

Each run produces a snapshot:

Run {
id: string
date: ISO timestamp
domain: string
location: string
results: Result[]
}

Result {
keyword: string
organicPosition: number | null // null = not found in checked depth
organicUrl: string | null // which page of the domain ranked
localPackPosition: number | null // null = not in local pack
checkedDepth: number // how many organic results were scanned
}

Store snapshots as JSON files in /data/runs/, named YYYY-MM-DD-HHmm.json. No database.

API integration
Put all SerpApi calls in a single adapter file: lib/serp-provider.ts
Export one function: fetchSerp(keyword, location): Promise<SerpResult>
Everything else imports only that function, so the provider can be swapped later without touching the app
Credentials from .env.local: SERPAPI_KEY
Endpoint is https://serpapi.com/search. Pin every parameter explicitly — do not rely on API defaults, because a default that shifts between runs invalidates the comparison:
engine=google
q — the keyword
location — the exact string from config, unchanged forever
gl=us
hl=en
device=desktop
start — pagination offset, multiples of 10 only
api_key
start snaps to page boundaries. Values between multiples of 10 return the same page, so only ever use 0, 10, 20.
Store the full parameter set alongside each snapshot in the run JSON. If any parameter changes later, the comparison is invalid and you need to be able to tell.
Parse organic_results for position and link. Parse local_results for the map pack.
Paginate with start=0, start=10, start=20. Stop early once the domain is found.
Depth is measured in pages, not results. Local commercial queries often return only 5–8 organic results per page because the map pack and ads take the space. Read maxPages from config, default 10.
SerpApi numbers position per page, not cumulatively. Page 2 restarts at 1. Confirmed by testing. The script must maintain its own running counter across pages: cumulative position = (total organic results on all prior pages) + position on current page.
Deduplicate by URL across pages. Page one may return 8 organic results while start=10 skips 10 slots in Google's own numbering, so page boundaries can overlap or leave gaps. If a URL already appears in the accumulated list, skip it rather than counting it twice.
Record checkedDepth as the actual number of organic results scanned, not the page count, so "Not in top N" is honest.
Rate limit: sequential requests with a small delay. Do not fire 16 requests in parallel.
On API failure for a single keyword, record the error on that result and continue. One bad keyword must not kill the run.
Log the number of API requests used per run and show it in the interface. The free tier is 250/month and silently running out is the most likely failure.
Config

A single config/tracker.json. Every search parameter lives here, so a run is fully described by this file plus the date.

json
{
"domain": "theartistrynp.com",
"location": "Portland, Oregon, United States",
"gl": "us",
"hl": "en",
"device": "desktop",
"maxPages": 10,
"keywords": [
"botox portland",
"botox beaverton",
"med spa portland",
"med spa beaverton",
"medical aesthetics portland",
"lip filler portland",
"dermal filler beaverton",
"sculptra portland",
"microneedling portland",
"skinpen microneedling beaverton",
"bbl treatment portland",
"broadband light portland",
"prp facial portland",
"nurse injector portland",
"medical weight loss beaverton",
"semaglutide portland"
]
}

maxPages is pages, not results. Three pages is roughly 15–24 organic results depending on how much room ads and the map pack take on each one.

Interface

Three views:

1. Run a check — shows current config, a Run button, live progress as each keyword completes ("4 of 16"), and an estimated cost. Disable the button while running.

2. Latest results — a table of the most recent run. Columns: Keyword, Organic position, Ranking page, Local pack. Show "Not in top 100" rather than blank or "null". Show the ranking URL as a path (/our-services/) not a full URL.

3. Compare — pick two runs, show a table with both positions and the change. Improvements and declines need to be distinguishable without relying on color alone (use an arrow or +/- as well).

Design requirements

This gets screenshotted and shown to non-technical business owners. It runs on the Lumanate Strategies design system.

The governing rule

No component may introduce a hex value, a px literal, a font size, a radius, or a duration that is not defined in the token block below. If something seems to need a value that isn't here, use the nearest defined one instead of inventing a new one. This is not a style preference — it's the rule the design system is built on.

Tokens — put these in globals.css under @theme
css
/_ Grounds _/
--color-surface: #f4efe2; /_ the page. warm cream _/
--color-surface-raised: #fbf7ec; /_ a card on that cream _/
--color-ground-dark: #2e4032; /_ forest green _/
--color-ground-deep: #26382b; /_ a shade deeper _/
--color-clay: #a9482f; /_ links on cream _/
--color-clay-deep: #7d3220; /_ clay under interaction _/

/_ Ink _/
--color-ink: #26382b; /_ headings on cream _/
--color-ink-soft: #46543f; /_ body copy on cream _/
--color-ink-inverse: #fdf6e7; /_ body copy on green _/
--color-ink-display: #fbf6e8; /_ headings on green _/
--color-lit-ink: #2b2013; /_ text on a solid gold fill _/

/_ Gold — one colour under three lighting conditions _/
--color-accent: #e8a33d; /_ DECORATION AND FILLS ONLY. never text _/
--color-accent-lift: #efb855; /_ gold as text, on green _/
--color-accent-ink: #7a6a44; /_ gold as text, on cream _/
--color-accent-warm: #f3cb7c; /_ large display type, dark grounds only _/
--color-accent-pale: #e9d9ae; /_ captions on green _/

/_ Type _/
--font-display: "Newsreader", Georgia, "Times New Roman", serif;
--font-body: "Arimo", Arial, Helvetica, sans-serif;

--text-display-l: clamp(2.125rem, 4.2vw, 3.5rem);
--text-display-m: clamp(1.5rem, 2.4vw, 1.75rem);
--text-numeral: clamp(1.75rem, 2.6vw, 2.125rem);
--text-lede: clamp(1.0625rem, 1.4vw, 1.3125rem);
--text-body: 1.125rem;
--text-small: 1rem;
--text-label: 0.8125rem;

--tracking-display: -0.015em;
--tracking-label: 0.18em;
--leading-heading: 1.1;
--leading-body: 1.7;
--measure-body: 62ch;

/_ Space _/
--space-section: clamp(4.5rem, 11vh, 8.75rem);
--space-gutter: clamp(1.25rem, 5vw, 4rem);
--space-stack-l: 3.25rem;
--space-stack-m: 2.25rem;
--space-stack-prose: 1.5rem;
--space-stack-s: 0.75rem;
--space-card: clamp(1.5rem, 2.6vw, 2rem);
--width-page: 73.75rem;

/_ Radius _/
--radius-s: 1rem;
--radius-m: 1.25rem;
--radius-l: 1.375rem;
--radius-pill: 62.5rem;

/_ Rules and focus _/
--rule: 1px;
--rule-thick: 1.5px;
--focus-width: 2px;
--focus-offset: 3px;

/_ Motion _/
--dur-fast: 220ms;
--dur-med: 420ms;
--ease-out: cubic-bezier(0.22, 0.61, 0.36, 1);
How to apply them
Page ground is --color-surface. Cards are --color-surface-raised with a --rule border in a low-opacity --color-ink.
Headings use --font-display at --text-display-m or --text-display-l, colour --color-ink, tracking --tracking-display.
Body and all table content use --font-body at --text-body, colour --color-ink-soft, leading --leading-body.
Column headers and eyebrows use --text-label, uppercase, --tracking-label.
Position numbers use --text-numeral in --font-display.
The Run button is a --radius-pill fill in --color-accent with --color-lit-ink text. On hover, --color-clay-deep fill with --color-ink-inverse text.
Links and interactive text on cream are --color-clay, hovering to --color-clay-deep.
Section dividers are --rule in --color-ink at low opacity.
Cards use --radius-l. Inner tiles use --radius-s.
Hard constraints from the system
--color-accent is never a text colour. Gold text on cream is --color-accent-ink. Gold text on green is --color-accent-lift. Gold as a fill only ever carries --color-lit-ink.
No shadows. The system defines exactly one, reserved for a button sitting on a photograph. Nothing in this app floats.
Two font families, no third. Uppercase labels use --font-body, not a display face.
Motion budget is an entrance and a colour change. No continuous animation, no spinners, no loading skeletons. Progress is honest text: "Checking 4 of 16."
No dark mode.
For the compare view

Improvement and decline must not be encoded in colour alone, and must not introduce new colours. Use --color-ink for improvement and --color-clay for decline — both are already legal text colours on cream — and pair each with an arrow and a signed number so the distinction survives a greyscale screenshot.

Register
Warm and editorial. A well-set print report, not an analytics dashboard.
& instead of "and" in headings and labels.
Italics only on the single load-bearing word in a headline. Never for emphasis in body copy.
Declarative and direct. No hedging, no exclamation points.
No em dashes in body copy.
Body copy capped at --measure-body.
Legibility for clients
Plain-language labels. "Organic position" not "SERP rank." "Google Maps listing" not "local pack" — if the term is used, define it once on screen.
A short plain-English note explaining that organic results and the map listing respond to different work.
Date and location shown prominently on every view. A screenshot without a date is useless.
Readable at screenshot resolution. Generous row height.
Explicitly do not
Do not add auth, user accounts, or multi-tenancy
Do not add a database
Do not deploy or add deployment config
Do not add charts in v1 — the table is the deliverable
Do not invent data or add mock results for empty states
Do not add features not listed here
Build order
Config file, types, and the SERP adapter with one hardcoded test keyword
Verify one real API call returns correct organic position and local pack
The run loop with pagination and snapshot writing
The three views
Brand styling last
