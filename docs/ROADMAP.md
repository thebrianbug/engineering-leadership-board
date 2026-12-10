# Roadmap and working notes

Everything needed to pick this up and keep going: what's decided and why, what's been tested, what's next, and what's still open. Update it as work happens; date every decision.

---

## 1. Purpose

Two jobs, in this order:

1. **Single-reader tool.** A daily digest of remote engineering leadership roles that pass one reader's screen, at companies not already on their list. Kept cheap in time and money.
2. **Public board, maybe later.** A free board for engineering leaders, screened on real requirements.

**Done means (single-reader version):** one week of daily digests surfaces **at least 5 passing roles at companies the reader didn't already know**, and a hand spot-check of 10 verdicts agrees with the board. If not, stop; don't build further.

## 2. Decisions (all 2026-12-09)

| Decision | Why |
|---|---|
| Name: **Engineering Leadership Board** | Covers EM through VP; parallel to SoundHerald's "VP Talent Board." Slash lists ("VP/Head/Director") were considered and dropped |
| Repo **`engineering-leadership-board`**, its own repo and database (renamed from `jobs` the same day) | A data pipeline doesn't belong in a content site's codebase or database |
| Public home, if ever: **its own subdomain** | Own deploy and database, like jobs.soundherald.com |
| Ingest **all leadership levels**, filter per reader | Most readers fit EM and Director, VP only at early stage. A VP-only board would mostly show roles that fail the screen |
| **Bun + TypeScript** | Runs TS directly, built-in test runner and Postgres client |
| **Postgres (Supabase)**, not SQLite | A daily GitHub Actions run can't keep a local file between runs; the public version reads the same tables with no migration; SQL makes daily diffs easy |
| **Claude Opus 5.5, low effort**, structured output via Zod | Schema-valid JSON every time; low effort keeps cost down for extraction. Haiku 5.5 gets tested on the same postings later; switch only if it makes the same calls |
| **Server-side refusal fallback on** (`fallbacks: 'default'`) | Default for Opus 5.5; a refused posting is retried on a fallback model instead of failing. Turn off if unwanted |
| **Extraction is profile-independent; screening is rules in code** | One extraction serves any reader. Rules are free, deterministic, testable, and re-run daily |
| **Every fact carries a quote; code verifies it** | Auditability over accuracy. A fail resting on an unverified quote drops to stretch |
| **Reader filters** (added same day): travel ≤ 20%, required specialist background (e.g. ML research) fails, Scrum/SAFe ceremony roles fail, Developer Productivity / Flow / Agile title families kept for the AI to judge | Each mirrors a rule already applied by hand |
| **Full-time and org size are optional filters, labels by default** (same day) | Neither is a hard requirement: contract work and larger orgs can still fit some roles. `--full-time-only` and `--org-size-max=SIZE` turn them into filters when wanted. Org size uses four sizes, not a headcount (a number is too fine-grained): one team (up to 15), several teams (16-50), an org (51-150), a large org (150+). A stated number maps to its size; otherwise the AI judges from the reporting structure |
| **`minComp` off until a walk-away number is set** | Many postings omit pay, and no walk-away number is set yet |
| **Ranking-only signals:** niche fit, pay at/above target, a profile language wanted, freshness (older than 60 days ranks lower) | Useful for ordering, too unreliable to filter on |
| **GitHub Actions** cron, **Resend** email | Runs without a laptop on; free tiers |
| **No LinkedIn, nothing behind a login** | Terms of service; and the board's value is that every fact is checkable from a public source |
| **Built from scratch** | No code, data, prompts, or design specifics from any employer |
| **Open source (MIT); reader data out of the repo** | The tool and its reasoning are public. The reader's profile and hand-picked companies live in gitignored `config/profile.json` and `config/seeds.json`, with tracked examples beside them; the daily run gets the profile from the `PROFILE_JSON` secret. Tests screen with the example profile |

## 3. Data sources

### Job boards (in use; tested 2026-12-09, free, no auth)

| Vendor | Endpoint | Notes |
|---|---|---|
| Greenhouse | `boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true` | Description is entity-escaped HTML. No structured remote flag; location text like "US or Canada" often omits "remote" even when it is |
| Ashby | `api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true` | Best data: plain text, `workplaceType`, `isRemote`, structured comp. Filter `isListed: false` |
| Lever | `api.lever.co/v0/postings/{slug}?mode=json` | Plain text plus `lists`; `workplaceType`; slugs are case-sensitive |

Not covered: Workday (large companies, mostly roles the screen fails anyway), SmartRecruiters, Workable, others.

### Company list

- **LastRound AI ATS company directory** (DataHub, CC BY 4.0, Aug 2026 snapshot): 9,935 rows, columns `ats_vendor, company_name, board_slug, last_crawled`. Greenhouse 4,966, Ashby 2,856, Lever 2,113. Public use requires credit to LastRound AI. CSV: `https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data/_r/-/ats-directory/lastroundai-ats-company-directory-2026-08.csv`
- Boards go stale: the run deactivates a company after 3 consecutive 404s.
- Gotcha: some companies appear under two vendors, live on one and empty on the other. Seed the board that has jobs.

### Discovery (not built)

| Source | Endpoint | Use |
|---|---|---|
| Himalayas | `himalayas.app/jobs/api/search?q=...` | Remote, cross-company, seniority and salary. "vp engineering" returned 279 hits on 2026-12-09 (noisy) |
| HN "Who is hiring" | `hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring` | Monthly thread; free text; early-stage startups |
| RemoteOK | `remoteok.com/api` | ~100 latest remote jobs; low priority |

Discovery's job is to find **companies**, then resolve each to its ATS board (try `{name}` slugs on all three vendors, or read the careers page for a board link) and add it to `companies` with `source = 'discovery'`.

### Signals (not built)

| Signal | Source | Notes |
|---|---|---|
| Funding | **SEC EDGAR Form D** (free official API; identify in `User-Agent`, ≤10 requests/sec) | US private raises within 15 days; amount and date, no investors or valuations; many filers are funds, so match against `companies` |
| Leadership moves (new CTO / VP Eng) | Google News RSS searches, company press pages, press-release feeds | Needs entity dedupe (company + person + role + event): the same move gets reported many times |
| Hiring surge | **This board's own data** | A company's open engineering roles jumping week over week, or a CTO/VP posting appearing. Free and unique |

### Paid options (not needed for now; prices from third-party reports, verify before buying)

- Apify ATS scraper actors (incl. Workday): ~$0.50–$12 per 1,000 jobs.
- TheirStack: free 200 credits/month; from ~$49/month for 1,500 jobs.
- JSearch (Google for Jobs wrapper): from ~$0.75 per 1,000 requests.
- Crunchbase: free API gone; basic ~$49–99/month; bulk ~$30k/year.

## 4. Sizing (2026-12-09)

- Random sample of 300 directory boards: 233 had live jobs; a loose title regex matched 116 leadership-ish titles, ~16% mentioning remote.
- Scaled to the full directory: **~3,800 leadership-ish titles, ~600 remote-ish**, before the AI screen. The current prefilter is stricter than that sample regex.
- First live run on 11 seed companies: 29 leadership titles, of which 5 were false hits (now excluded and in tests); 24 after the fix.

## 5. Costs

| Item | Estimate |
|---|---|
| Data sources | $0 |
| AI, first full pass, ~600 postings × (~3k in, ~500 out) | Opus 5.5 ($4 / $20 per M tokens): ~$13, about half via Batch API. Haiku 5.5 ($0.10 / $0.50): under $1 |
| AI, daily, ~20–50 new or changed postings | Opus 5.5: ~$0.50–1.50/day. Haiku 5.5: pennies |
| Supabase, GitHub Actions, Resend | Free tiers |

Prices from Anthropic's model table as cached 2026-11-03; check current pricing before relying on them. `--max-extract` (default 100 per run) is the brake.

## 6. Phases and next steps

### Phase 1: single-reader version (in progress)

- [x] Scaffold: fetchers, title prefilter, schema, extraction, screen, digest, workflow (2026-12-09)
- [x] Fetch, prefilter, screen, and digest tested end to end on live boards against a local Postgres; AI step stubbed with a hand-made extraction
- [ ] Create a Supabase project; put `DATABASE_URL` in `.env`
- [ ] Claude credentials: `ant auth login` locally, or `ANTHROPIC_API_KEY`
- [ ] `bun run migrate`, then `bun run import-directory --seeds-only`
- [ ] First AI run: `bun src/run.ts --companies=11 --max-extract=10 --no-email`
- [ ] Spot-check those 10 verdicts by hand; every disagreement becomes a test case or a prompt fix
- [ ] Import the full directory; let `--max-extract` work through the backlog over a few days (or build the Batch API step first)
- [x] Prepare for open source: reader profile and seeds moved to gitignored `config/`, MIT license (2026-12-09)
- [ ] Resend account and verified sender; GitHub repo; Actions secrets (including `PROFILE_JSON`); confirm one scheduled run
- [ ] One week of digests, then judge against the done criterion above

### Phase 1.5: cheap improvements, only if Phase 1 holds up

- [ ] Batch API path for backlogs (half price; note Batches don't accept `fallbacks`)
- [ ] Haiku 5.5 comparison on the same 50 postings; switch if the verdicts match
- [ ] Prompt caching on the system prompt if volume justifies it
- [ ] A small eval set: postings with hand-labeled correct verdicts, run before any prompt or model change
- [ ] Discovery: Himalayas + HN thread → resolve to ATS boards

### Phase 2: public board (only if useful to the first reader and 2–3 peers)

- [ ] SvelteKit on Vercel at its own subdomain, reading the same Supabase tables
- [ ] Tabs, adapted from SoundHerald: **Open roles** (all levels, filter by level), **Adjacent** (Staff / Principal Engineer), **Leadership moves**, **Funding**
- [ ] Each listing: title, company, location, pay, "Confirmed [date]" (seen on today's fetch), posted date, "New today," and the verdict reasons with their quotes
- [ ] Reader-set profile (years leading, manages managers, remote only, stacks, minimum pay); optional email digest
- [ ] Signals: Form D funding, leadership moves (deduped), hiring surges
- [ ] Link out to the employer; don't republish full posting text. Check each discovery source's terms before showing its data publicly. Credit LastRound AI
- [ ] Short disclaimer: re-checked daily, confirm on the employer's site

## 7. Inspiration

[SoundHerald's VP Talent Board](https://jobs.soundherald.com/) is the inspiration. Ideas borrowed from it: open roles and signals (leadership moves, funding) side by side; a "Confirmed [date]" trust marker; linking out to the employer instead of copying; a short disclaimer to confirm details on the employer's site.

This board's own focus: screening on requirements rather than titles, catching title inflation (bank "Vice President" roles, "VP Engineering" outside software), deduplicating roles and signals, and ranking signals by relevance to the reader.

## 8. Lessons from the first runs

- **Substring matching is a trap.** "Ruby on Rails" matched known-stack "ai" (r-ai-ls). Stack matching is now whole-word, with a test.
- **Bun's `SQL` serializes objects to JSON itself.** `JSON.stringify(obj)` into a `jsonb` column stores a JSON *string*, and reads back as a string. Pass objects directly.
- **Title false hits** from live data: "Executive Assistant, Office of the CTO," "Corporate Development Director," "Director, Professional Services Technical Architects," "Strategic Sourcing Manager, Engineering Technology & Software," "Director, GTM Engineering." All excluded and in `test/titles.test.ts`.
- **Don't trust location tags.** Greenhouse location text can omit "remote" for a remote role, and "Remote" tags can sit on roles requiring office days. Only structured `workplaceType` (Ashby, Lever) is used before the AI step; the AI judges remote status from the posting text.

## 9. Open questions

- Is the extraction prompt right? Unknown until the first spot-check.
- Opus 5.5 vs. Haiku 5.5 for extraction: decide on measured agreement, not price alone.
- How fresh is the directory? Re-check how many boards 404 after the first full run; look for a newer snapshot or build slug discovery.
- Scheduled-run time and timezone (currently 12:00 UTC).
- For Phase 2: board design, whether Adjacent (Staff / Principal) is worth a tab, and which discovery sources' terms allow public display.
