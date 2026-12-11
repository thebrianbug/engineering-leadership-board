# Roadmap and working notes

What's decided and why, and what's next. Remove steps once they're done; date every decision.

## 1. Purpose

1. **Phase 1: one reader.** A board of remote engineering leadership roles, updated daily, screened against filters the reader sets on the board. Cheap to run.
2. **Public board, maybe later.** A free board for engineering leaders, screened on real requirements. The board already keeps every reader's filters in their own browser, so going public needs hosting, not a rewrite.

**Phase 1 is done when** a week of daily runs surfaces **at least 5 passing roles the reader wouldn't have found otherwise**, and a hand spot-check of 10 verdicts agrees with the board. Until then, fix the screen before building more.

## 2. Decisions

| Decision | Why |
|---|---|
| Ingest **all leadership levels**, filter per reader (2026-12-09) | Which levels fit depends on the reader; their filters decide, so one ingest serves everyone |
| **Bun + TypeScript, Postgres (Supabase)** (2026-12-09) | Bun runs TS directly with a built-in test runner and Postgres client. A daily GitHub Actions run can't keep a SQLite file between runs |
| **Gemini 3.5 Flash-Lite through an OpenAI-compatible client, Zod structured output, low reasoning effort** (2026-12-10, replacing Claude Opus 5.5 from 2026-12-09) | Extraction is a narrow task that cheap models handle, and the quote check catches made-up quotes. Gemini's free tier covers a daily run, and since prompts are public postings its training use exposes nothing about a reader. Opus would have been about $130 a month at 100 postings a day. One client in OpenAI's format means OpenAI (gpt-6-luna), Groq (gpt-oss-120b), or a local Ollama are a `.env` change away. Not chosen: DeepSeek (valid JSON only, no schema), Gemini 3.x Flash (about 10 times the price) |
| **Extraction is profile-independent; screening is rules in code** (2026-12-09) | One extraction serves any reader. Rules are free, deterministic, and testable |
| **Every fact carries a quote; code verifies it** (2026-12-09) | Auditability over accuracy. A fail resting on an unverified quote drops to stretch |
| **Ranking-only signals** (2026-12-09, trimmed 2026-12-10): niche, freshness | Useful for ordering, too unreliable to filter on |
| **Low-value filters cut** (2026-12-10): total years, spoken languages, target pay, the currency control, and the org size and full-time filters | Total years only ever stretched, and years leading is what decides leadership fit. Languages are rarely asked for. Target pay duplicated the pay floor, and "Hiring in" sets the currency. Org size is often the AI's guess and contract roles are labeled anyway, so both stay as labels on each role. `total_years` and `languages_plus` left the extraction too, before its first real run. More filters went from 13 controls to 8 |
| **GitHub Actions cron; no LinkedIn, nothing behind a login** (2026-12-09) | Runs without a laptop on, on free tiers. Every fact stays checkable from a public source |
| **Open source (MIT); reader data out of the repo** (2026-12-09) | Hand-picked companies live in a gitignored `config/seeds.json` with a tracked example. Tests screen with a neutral profile (`test/reader.ts`). `test/repo.test.ts` fails on private terms in committable files |
| **Remote first, hybrid and on-site by filter** (2026-12-10, replacing "remote roles only" from 2026-12-09) | Work style chips (Remote, Hybrid, On-site, any combination; Remote by default), and a city-or-ZIP home with a distance (10 to 100 miles). The pipeline places each office from the job board's location and the cities the posting names (all-the-cities, GeoNames); the board looks up the reader's ZIP or city in the browser (zipcodes), so it never reaches the server. An office it can't place stretches rather than fails. Metro-name chips came first and were clumsy. The pipeline reads hybrid and on-site postings after remote ones, so the cap still goes to remote first |
| **Star and hide roles, kept in the reader's browser** (2026-12-11) | To sift the volume. A star keeps a role at the top of its tab, with no separate tab (fewer tabs, and a star is still where the verdict put it). A hidden role leaves the verdict tabs for a "Hidden" view, linked beside the search only once something is hidden. Marks are by role (company and title), so they cover every location, including later ones, and live apart from the filters so "Reset" keeps them. Nothing reaches the server |
| **The job board location decides the country when the posting doesn't** (2026-12-11) | A company posted each remote role once per country with one text naming no country, and every copy passed for a reader hiring only in the US. When the posting's text names no country, the countries in the job board's location field decide, quoted as "Location (from the job board): Thailand", a fact from the job board like the workplace field. The pipeline stores them (`location_countries`, from `src/geo.ts`); country names come from the runtime's own region names (`src/countries.ts`, every country, no data file), plus the spellings postings use and US states that share a country's name. Region picks ("Europe", "EMEA") match postings, not job board countries. On the data of 2026-12-11 it changed 47 verdicts, all that company's copies outside the US. Later the same day, after a review of the full board: a region in the job board's location (the European Union, EMEA, LatAm) fails a reader none of whose countries it holds (region membership in `src/countries.ts`, EMEA being everything outside the Americas and APAC), and the job board's location also decides when the model's countries rest on a quote that isn't in the posting (it once copied a sibling posting's "Brazil only") |
| **Demo and test boards left out** (2026-12-11) | The directory lists ATS vendors' demo and sandbox boards ("leverdemo", "ashby-embed-demo-org", "testboard"), and one put made-up roles on the board. A slug pattern (`src/directory.ts`) matches all 24 in the 2026-08 directory and no real company; imports skip them, and a migration turned off the ones already imported and closed their postings |
| **One row per role, not per posting** (2026-12-11) | Companies post one role once per city or country: one company's 6 manager roles across 13 countries were 78 rows. The board screens every posting on its own location, then groups by company and title (`src/group.ts`); the row leads with the best-fitting posting (pass, then stretch, then fail; between equal verdicts, one whose job board location is in the reader's picked countries) and lists the other locations with their own verdict and link. Tabs, counts, "New today", and search work on roles. The model's queue needed no change: identical text is read once, and same-title copies already wait until last |
| **Every verdict comes from a filter the reader can change** (2026-12-10) | What used to fail for everyone became filters: required certifications (on by default), clearances and background investigations (off; a federal background investigation is worth noting, not a fail). "Level unclear" became a label. The extraction now tags each requirement as a certification or a clearance |
| **Software engineering leadership is the board's scope, not a filter** (2026-12-10) | The "not software engineering leadership" filter was a checkbox nobody would untick: a reader who wants data science leadership needs another board. Like the title prefilter it now always applies, and those roles still show under Fail with their quote, so a wrong call by the model can be caught |
| **Check the directory in batches** (2026-12-10) | Every run checks the seeds and every company with open leadership roles, plus a batch of others (`--batch`, default 500), longest unchecked first. Fetching is free but slow across ~9.9k boards; the model, the step with a quota, stays capped by `--max-extract`. A plain `bun run daily` never fetches everything at once |
| **Rank the model's queue with free signals, not a coordinating AI call** (2026-12-10) | Before fetching, a company is only a name, and fetching is free, so it is the ranking pass. The job boards' department and team fields, kept since 2026-12-10, plus the title give each posting a cheap function guess (`roleFunction` in `src/titles.ts`), and each company's count of open engineering jobs is stored. The queue goes seeds, engineering-looking roles, `PRIORITY_COUNTRIES` (a deployment setting like `EXTRA_TITLE_FAMILIES`, unset by default), roles whose same-titled sibling hasn't been read, remote, most engineering jobs, newest. Order only: nothing is filtered on these guesses. A single model call classifying companies by name was set aside: it guesses on obscure startups with no quote to check, and ranking by a reader's niches would put the reader's preferences on the server. Revisit only if the model's quota becomes the bottleneck |
| **Cut reads before ranking them** (2026-12-10) | In the first directory batches about a third of pulled postings weren't software engineering leadership (investment banking "Infrastructure" roles, freelance "AI Trainer" gigs with executive titles, product directors, internships), so the title prefilter drops them, and postings stored before that are marked skipped. A role posted once per city with identical text is read once; the copy in the best-ranked place stands in line for the group, and the others reuse its reading with their own quote and office checks |
| **Only permanent extraction failures are marked as attempted** (2026-12-09) | Refusals, truncation, and invalid requests would repeat on the same text. Rate limits, overloads, network, and credential errors retry next run |
| **Saved vendor responses for offline parser tests** (2026-12-09) | Fetching and parsing are split (`fetchBoard` = `getJson` + `parseBoard`). `bun run capture-fixtures` saves trimmed real responses from the example seeds to `test/fixtures/`; tests snapshot the parsed output. A misparse gets reproduced from a saved response, not a live run |
| **Real model output, tested offline** (2026-12-10) | `bun run capture-extractions` has the model read up to 3 leadership roles from each example board (about 10 calls, by hand, when the prompt or schema changes) and saves them to `test/fixtures/extractions.json`. `test/extractions.test.ts` runs them through the schema, quote checks, office placement and the screen, and snapshots the verdicts, so `bun test` never calls a model. Postings from a reader's own seeds never become fixtures |
| **A SvelteKit board in `web/`, local for now** (2026-12-10) | SvelteKit 3 + Svelte 5 + Tailwind 4, the same stack a public board would use. Its own package, because svelte-check supports TypeScript 6 at most and the pipeline uses 7. postgres.js instead of Bun's `SQL`, so it runs on a Node host. Read only; hosting is a later decision |
| **Filters live in the reader's browser; the screen runs there; no email** (2026-12-10) | Replaces `config/profile.json`, the `PROFILE_JSON` secret, stored verdicts, and the Resend digest. The board runs `src/screen.ts` in the browser against settings in `localStorage`, so a change re-screens every role instantly and the server holds nothing about any reader. The pipeline stores each extraction's verified quotes, so the board screens without the posting text. Code the board imports (`countries.ts`, `extraction.ts`, `group.ts`, `match.ts`, `profile.ts`, `screen.ts`, `types.ts`) must import nothing Bun-only or AI-related. Settings are validated by a strict Zod schema; invalid or outdated settings fall back to the defaults. Cost: no reminder to look, which the reader chose |
| **Empty filter lists mean "don't check"** (2026-12-10) | A first visit has no countries, stacks, or specialties; failing everything on an empty list would hide the whole board |
| **Quick filters up front, the rest behind "More filters"; choices, not free text** (2026-12-10) | Most visits only need where you can be hired, years leading, pay, and level, so those stay in one row (the inspiration has a single filter). Everything else is one click away, with a count of what's set. Dropdowns and chips fill in the words postings use, which fixes the "US" vs "United States" trap and keeps settings valid. Only stacks and domains keep a small "Other" field |
| **Runs fully locally: Postgres in Docker Compose, one root `.env`** (2026-12-10) | Nothing to sign up for except a free Gemini API key. `compose.yaml` serves Postgres on port 54329 so it doesn't clash with another local Postgres; the pipeline and the board read the same `.env`. A hosted Postgres is only needed for unattended daily runs in Actions |
| **Schema and migrations in Drizzle; queries stay SQL** (2026-12-10, replacing a hand-written `db/schema.sql`) | `src/schema.ts` is the schema; `bun run db:generate` writes a migration into `db/migrations/` and `bun run migrate` applies the ones a database hasn't had, keeping the history in the database. Adopted before the hosted database existed, so its first migration is the whole schema. Drizzle 1.0 is a release candidate (`1.0.0-rc.6`), so the version is pinned. The queue's ordering and its correlated checks read better as SQL, so `src/run.ts` keeps Bun's `SQL` for queries, and the board doesn't import Drizzle at all |
| **One CI workflow tests, migrates, then deploys the board to Vercel** (2026-12-10) | `ci.yml` tests every push and pull request, including that the committed migrations match `src/schema.ts` and apply cleanly to an empty Postgres. On `main` it migrates production before deploying, so the new board never queries columns that don't exist yet. The board is built in the Action and uploaded prebuilt (`vercel build`, `vercel deploy --prebuilt`), because it imports the screen from `src/`, outside `web/`; Vercel's own Git builds stay off. Deploy steps skip until the secrets and variables exist |
| **Extra title families come from `EXTRA_TITLE_FAMILIES`** (2026-12-10) | The one reader choice that must stay on the server, because it decides what gets fetched. An Actions variable, comma-separated |

## 3. Data sources

| Vendor | Endpoint | Notes |
|---|---|---|
| Greenhouse | `boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true` | Entity-escaped HTML. No structured remote flag; location text like "US or Canada" often omits "remote" |
| Ashby | `api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true` | Best data: plain text, `workplaceType`, structured comp. Skip `isListed: false` |
| Lever | `api.lever.co/v0/postings/{slug}?mode=json` | Plain text plus `lists`; `workplaceType`; slugs are case-sensitive |

**Locations:** cities from GeoNames (CC BY 4.0, credit required) via the all-the-cities package; ZIPs from the zipcodes package (BSD).

**Companies:** the LastRound AI ATS company directory (DataHub, CC BY 4.0, Aug 2026 snapshot, 9,935 boards; public use requires credit). A company is deactivated after 3 consecutive 404s. Some companies appear under two vendors, live on one and empty on the other: seed the board that has jobs.

## 4. Sizing and cost (2026-12-09)

- A random sample of 300 directory boards scaled up to **~3,800 leadership-ish titles, ~600 remote-ish**, before the AI screen.
- AI cost on Opus 5.5 ($4 / $20 per M tokens): ~$13 for a first full pass of ~600 postings, ~$0.50 to $1.50 a day after. Haiku 5.5 would be under $1 and pennies. Everything else is free tiers. `--max-extract` is the brake.
- Gemini free tier, measured 2026-12-10: the per-minute limit (15) was hit, not the daily one (peak 100 of 500). Runs allow at most 14 call starts in any 60 seconds (a rolling window, so a small batch never waits), read up to 450 a run, and stop starting calls 20 minutes in (`--max-minutes`). In Actions the reading is split from the fetching: `read-postings.yml` starts 10 calls at once (with `fetch-boards.yml` fetching once a day) every 30 minutes and exits (480 a day at most), so no job sits waiting on the limit; the schedule does the spacing. Cron on GitHub rather than a delayed-message service (Upstash QStash): QStash would need a hosted endpoint to call, and GitHub's cron is free on a public repo. After the new title filter the directory holds roughly 4,000 postings: about a week of free daily runs, or a few long local runs. Pay (Tier 1, $5 prepaid) only to clear that backlog faster, or if new postings outgrow ~450 a day.
- The board sends every open extraction to the browser: roughly 2 KB each, so ~1 MB at 600 roles. Fine for one reader; page or trim it before going public.

## 5. Next steps

### Phase 1: single-reader version (in progress)

- [ ] Set filters on the board (`cd web && bun run dev`), then spot-check those 10 verdicts by hand; every disagreement becomes a test case or a prompt fix
- [ ] Work through the directory (imported 2026-12-10): the daily fetch checks a batch of 500, so about 19 more days from 2026-12-11; spot-check what the first batches turn up
- [ ] After the spot-check, count how often each rule fires; cut any that never fires or fires wrongly
- [ ] One week of daily runs, then judge against the done criterion

### Later, only if Phase 1 holds up

- Batch API for backlogs (half price; Batches don't accept `fallbacks`, so handle refusals in code)
- Haiku 5.5 comparison on 50 postings, and a small hand-labeled eval set run before any prompt or model change
- Greenhouse: list jobs without `content`, then fetch only leadership postings in full (most of each daily download is discarded today)
- Discovery beyond the directory (Himalayas search, HN "Who is hiring"), resolving each new company to its ATS board
- Boards that moved: about 13% of the directory's Ashby boards return 404 (95 of 704, 2026-12-10). Re-import a newer directory snapshot, and when a board is gone, try the same name on the other two vendors (several moved to Greenhouse under the same name). Boards on other systems (Workday, a company's own careers page) stay out of reach
- Signals: funding (SEC EDGAR Form D), leadership moves (news), hiring surges (this board's own daily diffs)
- Public board: trim or page what the page sends (every posting today), more location presets. Hosting is done (Vercel, deployed by CI)

## 6. Inspiration

[SoundHerald's VP Talent Board](https://jobs.soundherald.com/). Borrowed: roles and signals side by side, a "Confirmed [date]" trust marker, linking out instead of copying, a short disclaimer. This board's own focus: screening on requirements rather than titles, and catching title inflation (bank "Vice President" roles, "VP Engineering" outside software).

## 7. Lessons

- **Substring matching is a trap.** "Ruby on Rails" matched known-stack "ai" (r-ai-ls). Matching is whole-word, with a test.
- **Whole-word matching has the opposite trap.** A reader's "US" doesn't match a posting's "United States", so location presets fill in every spelling.
- **Bun's `SQL` serializes objects to JSON itself.** `JSON.stringify(obj)` into a `jsonb` column stores a string. Pass objects.
- **Titles mislead in both directions.** Assistants to a CTO and go-to-market engineering roles look like engineering leadership; an engineering manager for a design systems team looks like design. Every real false hit goes into `test/titles.test.ts`.
- **Don't trust location tags.** Only structured `workplaceType` is used before the AI step; the AI judges remote status from the text.
- **A fail needs a real quote, even for rules about the title.** A null quote quietly drops a fail to stretch, so title-based rules quote the title.
- **A rule that needs a quote needs the prompt to ask for one.** On 2026-12-11, 37 roles sat in Stretch, about 15 of them not engineering leadership at all: the model said so but gave no quote, so the rule could only say "check by hand". The fix was the prompt: the header lines ("Title: ...", "Workplace (from the job board): ...") count as quotes, and a quote is required when the role isn't engineering leadership or isn't remote. A re-read of the 80 affected postings left 1 and 3 unquoted, and Stretch went to 13, all real calls. The same review taught the screen to match a reader's specialties against the verified quote, not only the model's summary of it.
- **Decode every HTML entity, not a hand-picked few.** An undecoded `&eacute;` breaks quote verification, because the model quotes the decoded text.
- **Look at real samples before trusting a filter or an example.** A small capture of real responses found three title false hits and an example board with zero jobs.
- **SvelteKit 3 moved things.** Config lives in `vite.config.ts` (no `svelte.config.js`), `$lib` is `#lib` with explicit extensions, env vars are declared in `src/env.ts` and read from `$app/env/private`, `config.alias` is deprecated, and `data-sveltekit-noscroll` became `data-sveltekit-reset="false"`. Vite 8 allows one dev server per project.
- **SvelteKit reads `.env` from its own `env.dir`, not Vite's `envDir`.** Tests that pass variables on the command line never notice; run the board the way the README says before calling setup done.
- **"Credit balance too low" comes back as a 400, like an invalid request.** Classify account problems (no credit, 401, 403) before treating a 400 as the posting's fault, or a first run on an empty account marks every posting as attempted.
- **Restart the board's dev server after changing `src/`.** Vite caches modules outside `web/`; a new export there gave a 500 until a restart.
- **Upgrade saved settings, don't reject them.** Rejecting settings that miss a newly added key wiped a reader's filters on every release; `upgradeProfile` keeps each value that still fits.
- **In Svelte 5, an `oninput` handler runs before `bind:value` updates.** Read `e.currentTarget.value` in the handler instead of the bound variable.
- **Public repos lose scheduled workflows** after 60 days without repo activity. If the board stops updating, check whether Actions disabled the schedule.

## 8. Open questions

- Is the extraction prompt right? Unknown until the first spot-check.
- How fresh is the directory? Count 404s after the first full run.
