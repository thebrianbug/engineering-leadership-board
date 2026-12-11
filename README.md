# Engineering Leadership Board

Open remote engineering leadership roles (Engineering Manager, Director, Head of, VP), screened against what actually decides fit, not just the title.

Most leadership postings say more than their titles. "VP of Engineering" can mean a lithium plant. "Remote" can mean four days a week in New York. "10+ years" can mean in software or in management, and a keyword filter can't tell which. This board reads each posting with an AI model, pulls out the facts that decide fit, shows the exact sentence each fact came from, and checks in code that the sentence is really there. Then it screens each role against your filters and reports **pass**, **stretch**, or **fail**, with the reasons.

Inspired by [SoundHerald's VP Talent Board](https://jobs.soundherald.com/), built for engineering leaders.

**Scope:** remote roles first, in companies whose jobs are on Greenhouse, Ashby, or Lever. Hybrid and on-site roles are read too, after remote ones, and shown when your filters allow them.

**Status:** scaffolded 2026-12-09. Fetching, the title prefilter, and the screen are tested on live boards; the AI extraction is written but hasn't had its first real run. The board (`web/`) runs locally and isn't deployed. Plan and decisions: [docs/ROADMAP.md](docs/ROADMAP.md).

## Getting started

Everything runs on your machine: a local Postgres in Docker, the pipeline that fills it, and the board in your browser. The only thing that leaves your machine is each posting's text, sent to an AI model (Gemini, by default) to be read.

### 1. What you need

| | Version | Why |
|---|---|---|
| [Bun](https://bun.sh) | 1.4 or later | Runs the pipeline and installs packages |
| [Node.js](https://nodejs.org) | 22.17 or later | Runs the board (SvelteKit 3) |
| [Docker](https://docs.docker.com/get-docker/) or Podman, with Compose | any recent | Runs the local Postgres |
| A Google account | | For a free Gemini API key (step 3) |

**Cost:** nothing on the Gemini free tier: 15 requests a minute and 500 a day for Flash-Lite as of 2026-12-10 (Google sets and can change its limits, shown in AI Studio under Rate limits). Runs pace themselves under both. With billing on, the default model (Gemini 3.5 Flash-Lite, $0.30 in and $2.50 out per million tokens) costs about $0.004 a posting, or about $0.40 for a full run. Each posting is read once unless it changes. Everything else is free.

### 2. Install

```sh
git clone <this repository's URL> engineering-leadership-board
cd engineering-leadership-board
bun install
cd web && bun install && cd ..
```

### 3. Configure

```sh
cp .env.example .env
```

Leave `DATABASE_URL` as it is: it points at the local Postgres from step 4. The pipeline and the board both read this one file.

Then get a free Gemini API key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) (sign in with a Google account, then "Create API key") and paste it after `GEMINI_API_KEY=` in `.env`. That key is the only one the pipeline needs.

The free tier should cover a daily run; Google shows your limits at [aistudio.google.com/rate-limit](https://aistudio.google.com/rate-limit). Google may use free-tier prompts to improve its products; here the prompts are public job postings and nothing about you, so nothing private is shared. With billing turned on, prompts aren't used that way.

**Another provider:** any service with an OpenAI-compatible API works (OpenAI, Groq, a local Ollama, and others). Set `EXTRACT_BASE_URL`, `EXTRACT_MODEL`, and `EXTRACT_API_KEY` in `.env`; see `.env.example`.

Optionally, list the companies you most want to watch. They're checked first on every run:

```sh
cp config/seeds.example.json config/seeds.json
```

Each entry is `{ "ats": "greenhouse" | "ashby" | "lever", "slug": "...", "name": "..." }`. The slug is the company's ID in its job board's URL: `boards.greenhouse.io/figma` is `greenhouse` / `figma`, `jobs.ashbyhq.com/linear` is `ashby` / `linear`, `jobs.lever.co/palantir` is `lever` / `palantir`. `config/seeds.json` is gitignored. Without it, the example companies are used.

### 4. Start the database

```sh
docker compose up -d     # Postgres on localhost:54329, data kept in a Docker volume
bun run migrate          # applies the migrations in db/migrations/; safe to re-run
```

### 5. Load companies and do a small first run

```sh
bun run import-directory --seeds-only            # just your seeds (or the examples)
bun src/run.ts --batch=5 --max-extract=10           # your seeds plus 5 more companies, at most 10 postings read by the model
```

The run prints how many boards it fetched, how many leadership postings it kept, and how many the model read. If it says `No model API key`, set `GEMINI_API_KEY` (step 3) and run it again: postings already fetched aren't fetched twice. If it stops with "a problem with the model account or quota", the key is wrong or the day's free quota is used up; the postings are retried next run.

### 6. Open the board

```sh
bun run board            # http://localhost:5173
```

Pick where you can be hired, your years leading teams, and the levels you want; the rest is under "More filters". Your filters are saved in this browser. Star a role to keep it at the top of its tab, or hide it to clear it out; both are saved in this browser too, by role, so they cover every location a company posts it in. Before trusting the verdicts, open a few roles and check the reasons against the posting itself.

### 7. Go wider

```sh
bun run import-directory     # adds the ~9.9k companies of the LastRound AI directory
bun run daily                # seeds, companies with open roles, and 500 more; the model reads up to 450 new postings
```

Run `bun run daily` once a day. Each run checks your seeds and every company with open leadership roles, so changes and closings are caught, plus a batch of 500 other companies, longest unchecked first: the whole directory is covered in about 20 runs, never all at once. The model reads at most 450 new or changed postings a run, at most 14 call starts in any minute (`EXTRACT_RPM`), for at most 20 minutes from the start of the run (`--max-minutes`); whatever is left waits for the next run. On the free tier that is about 260 a run; `--max-minutes=40` reads the full 450. In GitHub Actions the reading is split into small runs instead (see [Running it in GitHub Actions](#running-it-in-github-actions)). Order: seeds first, then roles whose title and job board department look like engineering, then roles in your `PRIORITY_COUNTRIES`, then roles whose same-titled sibling elsewhere hasn't been read, then remote roles, then companies with the most engineering jobs open, then newest. Order only: every posting is read eventually. Pass `--batch=N` or `--max-extract=N` to go faster or slower.

| Flag for `bun src/run.ts` (or `bun run daily --`) | Effect |
|---|---|
| `--batch=N` | Besides seeds and companies with open roles, check N more, longest unchecked first (default 500) |
| `--max-extract=N` | Cap postings read by the model this run (default 450, under the free tier's 500 a day): the cost brake |
| `--max-minutes=N` | Stop starting model calls N minutes after the run began (default 20, inside the CI job's 30-minute timeout) |
| `--no-extract` | Fetch and store only, no AI |

### Stopping and starting again

`docker compose stop` stops the database and keeps the data; `docker compose up -d` brings it back. `docker compose down -v` deletes the database for a fresh start (then `bun run migrate` again). Stop the board with Ctrl+C.

### If something goes wrong

- **The board says "No database configured".** `.env` is missing or has no `DATABASE_URL`. It must be in the repo root, not in `web/`.
- **The board says "No roles yet".** No postings have been read by the model yet: run step 5 with `GEMINI_API_KEY` set (step 3).
- **`connection refused` from the pipeline.** The database isn't running: `docker compose up -d`.
- **Port 54329 or 5173 is in use.** Change the left-hand port in `compose.yaml` and `DATABASE_URL` together, or stop the other process. Vite also refuses to start a second board for the same project.
- **Using a hosted Postgres instead** (for example Supabase, which the GitHub Actions runs need): see [Running it in GitHub Actions](#running-it-in-github-actions), and skip step 4's `docker compose`.

## How it works

```
companies ─► fetch boards ─► title prefilter ─► store + diff ─► AI extraction ─► verify quotes ─► board: screen with your filters
 (free)        (free)           (free)            (free)        (new/changed     (free)          (free, in your browser)
                                                                 postings only)
```

1. **Companies.** Your `config/seeds.json`, checked first, plus the [LastRound AI ATS company directory](https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data): ~9.9k companies with their Greenhouse, Ashby, or Lever board IDs.
2. **Fetch** (`src/sources.ts`). Each vendor's public job board API, about 20 boards at a time. No keys, no scraping.
3. **Title prefilter** (`src/titles.ts`). Keeps engineering leadership titles, plus families like Developer Productivity and Engineering Effectiveness and any in `EXTRA_TITLE_FAMILIES`; drops HR, product, design, sales, hardware, data science, banking, freelance gigs, and internships. A posting stored before the filter tightened is marked skipped: never read, never shown.
4. **Store and diff** (`src/schema.ts`). Posting text is hashed; only new or changed postings go to the model. A role posted once per city with the same text is read once, and the others reuse that reading. Postings gone from a board that fetched fine are marked closed.
5. **Extract** (`src/extract.ts`, schema in `src/extraction.ts`). The model (Gemini by default, through its OpenAI-compatible API, with the answer held to the schema) returns the facts that decide fit, each with a word-for-word quote: function, level, years leading teams, managing managers, required certifications, whether the job centers on one stack, real remote status and countries, pay, company stage, product domain, employment type, travel, org size, specialist background, role focus. It records only what the posting says, so one extraction serves any reader.
6. **Verify** (`src/match.ts`). A quote counts only if it's in the posting (ignoring whitespace and curly punctuation). Office cities are placed on the map by code (`src/geo.ts`), from the job board's location and the cities the posting names. The pipeline stores the verified quotes next to the extraction. A fail resting on an unverified quote drops to "stretch, check by hand."
7. **Screen** (`src/screen.ts`, run by the board). Plain rules against your filters, in your browser, re-run on every role whenever you change a filter.

## The board

`bun run board` from the repo root (or `bun run dev` in `web/`) serves it at http://localhost:5173, reading `DATABASE_URL` from the root `.env`. `bun run check` in `web/` typechecks it.

Quick filters on top, more behind "More filters"; Pass, Stretch, and Fail tabs with counts; search; a "New today" badge and filter; "Confirmed" and posted dates; and each role's reasons with their quotes, linking to the employer's own posting. The tab is in the URL (`?verdict=stretch`).

Filters, stars, and hidden roles are saved in your browser (`localStorage`) and never sent anywhere: the server holds no reader data. The board is SvelteKit 3 with Tailwind 4, reading Postgres through [postgres.js](https://github.com/porsager/postgres) rather than Bun's `SQL`, so it runs on any Node host (Node 22.17 or later). It isn't deployed anywhere yet.

## Your filters

Every pass, stretch, or fail comes from a filter you can change, with one exception: the board's scope. Roles that aren't software engineering leadership (a Data Science director, a VP of process engineering) always fail, shown under Fail with the quote so a wrong call can be caught. Anything else is only a label. A first visit starts permissive, except for remote work and required certifications, each a filter you can turn off. Controls are dropdowns, chips, and searchable lists rather than free text: a choice fills in the words postings actually use (picking "United States" also matches "US", "USA", and "North America"). The choices live in `web/src/lib/presets.ts`; the fields they set are documented in `src/profile.ts`.

**Quick filters**, always visible:

| Filter | Fails or stretches on |
|---|---|
| Hiring in | Hiring limited to places you can't be hired in: the countries the posting names, or, when it names none, the countries or regions in the job board's location (a role posted once per country, or for a region such as Europe). Anywhere: don't check. Also sets your currency |
| Work style | Remote, Hybrid, On-site, in any combination (Remote by default). A role of a kind you didn't pick fails; "remote status unclear" stretches unless all three are picked (none picked: don't check) |
| Near (city or ZIP), within N miles | Shown once Hybrid or On-site is picked: a hybrid or on-site office farther than that fails; one the pipeline couldn't place stretches (no location: don't check). Your location is looked up in your browser and never leaves it |
| Years leading teams | Years leading asked for: up to yours + 1.5 passes, + 3.5 stretches, more fails if required |
| Pay floor | A posted max below it (stretch) |
| Level | Levels you turn off |

**More filters:**

| Filter | Fails or stretches on |
|---|---|
| Rule out | Roles requiring a certification or license (on); roles requiring a clearance or background investigation (off). Whatever isn't ruled out shows as a label |
| I've managed managers | Managing managers required |
| Stacks you've shipped; specialties | Main deliverable on another stack; a required specialty you don't have (none picked: don't check) |
| Head, VP, and CTO roles | Company stages where those roles fit |
| Travel; role focus | More travel; focuses you rule out (e.g. Scrum ceremony roles) |
| Product domains (optionally AI products only) | Ranking only |

Labels, never filters: org size, contract or part-time, a certification or clearance you didn't rule out, hybrid or on-site when allowed, and an unclear level. Older than 60 days ranks lower. Pay is compared only when posted in your currency, which "Hiring in" sets.

## Configuration

`.env` (see `.env.example`): `DATABASE_URL`; `GEMINI_API_KEY`; optional `EXTRACT_MODEL` (default `gemini-3.5-flash-lite`), and `EXTRACT_BASE_URL` with `EXTRACT_API_KEY` for another OpenAI-compatible provider; optional `EXTRA_TITLE_FAMILIES`, comma-separated title phrases for the prefilter to keep; optional `PRIORITY_COUNTRIES` (e.g. `US,Canada`), countries whose roles the model reads first, an order and never a filter; optional `EXTRACT_RPM` (default 14), model call starts allowed in any 60 seconds, raised on a paid tier.

## Running it in GitHub Actions

Two workflows share the work, and never run at the same time:

| Workflow | When | What |
|---|---|---|
| `fetch-boards.yml` | Once a day | Fetches the job boards and stores new or changed postings. No model calls. Migrations run only in the deploy (`ci.yml`), after the tests pass |
| `read-postings.yml` | Every 30 minutes | Starts up to 10 model calls at once (under the free tier's 15 a minute) and exits: no waiting on the rate limit. 48 runs make at most 480 calls a day, under the free tier's 500. With nothing waiting it exits in about a minute |

Both run on a schedule. In a fork, GitHub keeps scheduled workflows off until you turn them on in the Actions tab: do that after the steps below. Actions can't reach a database on your laptop, so set up a hosted Postgres first. With Supabase (the free plan is enough):

1. **Create a project** at [supabase.com](https://supabase.com). Keep the database password.
2. **Copy the session pooler connection string:** the project's **Connect** button, then **Session pooler**. Use the pooler, not the direct connection: the direct one is IPv6 only, and GitHub's runners don't have IPv6. Put your password into it.
3. **Point `.env` at it:** comment out the local `DATABASE_URL` line and add the Supabase one, as `.env.example` shows. Local runs and the board now use the same data as the Actions.
4. **Create the tables:** `bun run migrate`. This is also the connection test. The schema turns on row level security, which closes Supabase's Data API to these tables; the pipeline and the board connect as the owner and aren't affected.
5. **Load companies:** `bun run import-directory` (your `config/seeds.json` too, if you have one). Or, to keep what your local database has already read, copy it over instead, into the empty tables: `docker compose exec -T db pg_dump -U postgres --data-only -t companies -t postings postgres | docker compose exec -T db psql -v ON_ERROR_STOP=1 "$(grep '^DATABASE_URL=' .env | cut -d= -f2-)"`. The local container is the source; the Supabase string comes from `.env`. Only the two tables are copied: the migration history is the new database's own.
6. **Add the repository secrets and variables** (Settings, Secrets and variables, Actions), or with the GitHub CLI: `gh secret set DATABASE_URL` and `gh secret set GEMINI_API_KEY` (each prompts for the value), and optionally `gh variable set PRIORITY_COUNTRIES --body US`, plus `EXTRA_TITLE_FAMILIES` or `EXTRACT_RPM`.
7. **Run each once by hand** and read the logs: `gh workflow run fetch-boards.yml`, wait for it, then `gh workflow run read-postings.yml`.
8. **Turn on the schedules:** in a fork, enable the workflows in the Actions tab.

On days you want the backlog to move faster, run `bun run daily --max-minutes=40` on your machine: whatever it reads is no longer waiting for the Actions. Actions logs are public on a public repo, so runs log counts only. GitHub turns off scheduled workflows after 60 days without repo activity; re-enable them in the Actions tab if the board stops updating.

## Putting the board online

`.github/workflows/ci.yml` tests every push and pull request. On `main` it then migrates the production database and deploys the board to Vercel, built in the Action (the board imports the screen from `src/`, outside `web/`). Until the steps below are done, those deploy steps skip instead of failing.

1. **Create the Vercel project from your machine**, without connecting the Git repository (the Action deploys, so Vercel shouldn't build pushes too): `cd web && bunx vercel link`. Leave **Root Directory** empty. `web/.vercel/project.json` (gitignored) now holds the project's ids.
2. **Environment variables** in the Vercel project (Settings, Environment Variables, Production):
   - `DATABASE_URL`: the Supabase **transaction pooler** string (port 6543), which suits short-lived serverless functions; the board's client already turns off prepared statements, which that pooler needs. The pipeline keeps the session pooler.
   - Optional `SITE_CREDIT_NAME` and `SITE_CREDIT_URL`: a "Built by" link in the footer. Set on the host, so the repo names no one.
3. **GitHub settings** for the deploy: a `VERCEL_TOKEN` secret (vercel.com/account/tokens), and `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` variables from `web/.vercel/project.json`, which aren't secret: `gh secret set VERCEL_TOKEN`, `gh variable set VERCEL_ORG_ID --body <orgId>`, `gh variable set VERCEL_PROJECT_ID --body <projectId>`. The deploy job runs in a `Production` environment, which GitHub creates on the first run; add required reviewers there if you want to approve each deploy.
4. **Deploy:** push to `main`, or re-run the latest CI run. Then under the project's **Domains** add your domain and create the DNS record Vercel shows (a `CNAME` for a subdomain) at your DNS provider.

The page tells the CDN to keep a copy for 10 minutes (the data changes at most every 30), so visits rarely reach the database. Filters stay in each visitor's browser.

## Changing the schema

The schema is `src/schema.ts` ([Drizzle](https://orm.drizzle.team/)). After changing it, run `bun run db:generate` to write a migration into `db/migrations/`, read the SQL it wrote, and commit both. `bun run migrate` applies whatever a database hasn't had yet, locally and on every deploy. CI fails a schema change that has no migration. Queries stay plain SQL through Bun's `SQL`.

## Tests

```sh
bun test                    # unit tests, no network and no model calls
bun run check               # typecheck
bun run capture-fixtures    # refresh the saved vendor responses, then: bun test --update-snapshots
bun run capture-extractions # re-read the example postings with the model (about 10 calls), then: bun test --update-snapshots
```

Parsers run against real Greenhouse, Ashby, Lever, and directory responses saved in [`test/fixtures/`](test/fixtures/README.md), with the parsed output snapshotted, so a parser problem can be reproduced and fixed offline. Screen tests are modeled on real postings judged by hand and screen with a neutral test profile (`test/reader.ts`), the same way the board does. When a live run gets a title or verdict wrong, that case goes into `test/` before the fix. `test/repo.test.ts` also checks the style of the docs and the board's copy and, where `config/private-terms.txt` or `config/seeds.json` exists, that no tracked file contains those private terms.

## Data and credits

- Company directory: [LastRound AI hiring data](https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data), CC BY 4.0.
- City locations: [GeoNames](https://www.geonames.org/), CC BY 4.0, through the [all-the-cities](https://github.com/zeke/all-the-cities) package (MIT). ZIP locations: the [zipcodes](https://github.com/davglass/zipcodes) package (BSD).
- Job data comes from each employer's own public job board. Every listing links back to the employer; confirm details there before applying.
- No LinkedIn data and nothing behind a login.

## License

[MIT](LICENSE).
