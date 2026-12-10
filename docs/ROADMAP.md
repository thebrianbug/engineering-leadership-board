# Roadmap and working notes

What's decided and why, what's been tested, what's next. Update it as work happens; date every decision.

## 1. Purpose

1. **Single-reader tool.** A daily digest of remote engineering leadership roles that pass one reader's screen, at companies not already on their list. Kept cheap in time and money.
2. **Public board, maybe later.** A free board for engineering leaders, screened on real requirements.

**Done means (single-reader version):** one week of daily digests surfaces **at least 5 passing roles at companies the reader didn't already know**, and a hand spot-check of 10 verdicts agrees with the board. If not, stop; don't build further.

## 2. Decisions

| Decision | Why |
|---|---|
| **Engineering Leadership Board**, its own repo and database (2026-12-09) | Covers EM through VP. A data pipeline doesn't belong in a content site's codebase |
| Ingest **all leadership levels**, filter per reader (2026-12-09) | Most readers fit EM and Director, VP only at early stage. A VP-only board would mostly show roles that fail the screen |
| **Bun + TypeScript, Postgres (Supabase)** (2026-12-09) | Bun runs TS directly with a built-in test runner and Postgres client. A daily GitHub Actions run can't keep a SQLite file between runs |
| **Claude Opus 5.5, low effort, Zod structured output, server-side refusal fallback** (2026-12-09) | Schema-valid JSON every time; low effort keeps extraction cheap. Haiku 5.5 gets compared on the same postings; switch only if it makes the same calls |
| **Extraction is profile-independent; screening is rules in code** (2026-12-09) | One extraction serves any reader. Rules are free, deterministic, testable, and re-run daily |
| **Every fact carries a quote; code verifies it** (2026-12-09) | Auditability over accuracy. A fail resting on an unverified quote drops to stretch |
| **Optional filters are labels by default** (2026-12-09) | Contract roles and larger orgs can still fit, so `fullTimeOnly` and `orgSizeMax` are off unless set. Org size uses four sizes, not a headcount: one team (up to 15), several teams (16-50), an org (51-150), a large org (150+) |
| **Ranking-only signals** (2026-12-09): niche, pay at or above target, a profile language wanted, freshness | Useful for ordering, too unreliable to filter on |
| **GitHub Actions cron, Resend email; no LinkedIn, nothing behind a login** (2026-12-09) | Runs without a laptop on, on free tiers. Every fact stays checkable from a public source |
| **Open source (MIT); reader data out of the repo** (2026-12-09) | The reader's profile and hand-picked companies live in gitignored `config/` files with tracked examples; the daily run gets the profile from the `PROFILE_JSON` secret. Tests screen with the example profile. `test/repo.test.ts` fails on private terms in tracked files |
| **Every reader-specific rule lives in the profile, validated by Zod** (2026-12-09) | Leadership-years thresholds (own years + 1.5 pass, + 3.5 stretch), hireable countries, rejected levels, executive stages, and niches were hardcoded to one reader. A strict schema rejects typos instead of silently loosening the screen. The per-run filter flags went with it: edit the profile instead |
| **Only permanent extraction failures are marked as attempted** (2026-12-09) | Refusals, truncation, and invalid requests would repeat on the same text. Rate limits, overloads, network, and credential errors retry next run instead of losing the posting |
| **Saved vendor responses for offline parser tests** (2026-12-09) | Fetching and parsing are split (`fetchBoard` = `getJson` + `parseBoard`). `bun run capture-fixtures` saves trimmed real responses from the example seeds to `test/fixtures/`; tests snapshot the parsed output. A misparse gets reproduced from a saved response, not a live run |

## 3. Data sources

| Vendor | Endpoint | Notes |
|---|---|---|
| Greenhouse | `boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true` | Entity-escaped HTML. No structured remote flag; location text like "US or Canada" often omits "remote" |
| Ashby | `api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true` | Best data: plain text, `workplaceType`, structured comp. Skip `isListed: false` |
| Lever | `api.lever.co/v0/postings/{slug}?mode=json` | Plain text plus `lists`; `workplaceType`; slugs are case-sensitive |

**Companies:** the LastRound AI ATS company directory (DataHub, CC BY 4.0, Aug 2026 snapshot, 9,935 boards; public use requires credit). A company is deactivated after 3 consecutive 404s. Some companies appear under two vendors, live on one and empty on the other: seed the board that has jobs.

## 4. Sizing and cost (2026-12-09)

- A random sample of 300 directory boards scaled up to **~3,800 leadership-ish titles, ~600 remote-ish**, before the AI screen.
- First live run on 11 seed companies: 29 leadership titles, 5 false hits (now excluded, in tests).
- AI cost on Opus 5.5 ($4 / $20 per M tokens): ~$13 for a first full pass of ~600 postings, ~$0.50 to $1.50 a day after. Haiku 5.5 would be under $1 and pennies. Everything else is free tiers. `--max-extract` (default 100) is the brake.

## 5. Next steps

### Phase 1: single-reader version (in progress)

- [x] Scaffold, and fetch / prefilter / screen / digest tested end to end on live boards against a local Postgres, AI step stubbed (2026-12-09)
- [x] Prepare for open source; move every reader-specific rule into the profile; fix the review findings; offline parser fixtures (2026-12-09)
- [ ] Supabase project and `DATABASE_URL`; Claude credentials (`ant auth login`, or `ANTHROPIC_API_KEY`)
- [ ] `bun run migrate`, then `bun run import-directory --seeds-only`
- [ ] First AI run: `bun src/run.ts --companies=11 --max-extract=10 --no-email`
- [ ] Spot-check those 10 verdicts by hand; every disagreement becomes a test case or a prompt fix
- [ ] Import the full directory and let `--max-extract` work through the backlog
- [ ] Resend sender; GitHub repo; Actions secrets (including `PROFILE_JSON`); confirm one scheduled run
- [ ] One week of digests, then judge against the done criterion

### Later, only if Phase 1 holds up

- Batch API for backlogs (half price; Batches don't accept `fallbacks`, so handle refusals in code)
- Haiku 5.5 comparison on 50 postings, and a small hand-labeled eval set run before any prompt or model change
- Greenhouse: list jobs without `content`, then fetch only leadership postings in full (most of each daily download is discarded today)
- Discovery beyond the directory (Himalayas search, HN "Who is hiring"), resolving each new company to its ATS board
- Signals: funding (SEC EDGAR Form D), leadership moves (news), hiring surges (this board's own daily diffs)
- Public board: listings with their verdict quotes, a reader-set profile, link out to employers, credit LastRound AI

## 6. Inspiration

[SoundHerald's VP Talent Board](https://jobs.soundherald.com/). Borrowed: roles and signals side by side, a "Confirmed [date]" trust marker, linking out instead of copying, a short disclaimer. This board's own focus: screening on requirements rather than titles, and catching title inflation (bank "Vice President" roles, "VP Engineering" outside software).

## 7. Lessons

- **Substring matching is a trap.** "Ruby on Rails" matched known-stack "ai" (r-ai-ls). Matching is whole-word, with a test.
- **Bun's `SQL` serializes objects to JSON itself.** `JSON.stringify(obj)` into a `jsonb` column stores a string. Pass objects.
- **Title false hits** from live data ("Executive Assistant, Office of the CTO," "Director, GTM Engineering," and others) are excluded and in `test/titles.test.ts`.
- **Don't trust location tags.** Only structured `workplaceType` is used before the AI step; the AI judges remote status from the text.
- **A fail needs a real quote, even for rules about the title.** The SVP rule passed a null quote, so every SVP "fail" quietly dropped to stretch. The level rule now quotes the title.
- **Decode every HTML entity, not a hand-picked few.** An undecoded `&eacute;` breaks quote verification, because Claude quotes the decoded text. The `entities` package handles the full set.
- **Look at real samples before trusting a filter.** The first fixture capture found three title false hits (two product design directors, and a Software Engineer title matching the Developer Productivity role family) and an example Lever board with zero jobs. All in tests now.
- **Public repos lose scheduled workflows** after 60 days without repo activity. If the digest stops, check whether Actions disabled the schedule.

## 8. Open questions

- Is the extraction prompt right? Unknown until the first spot-check.
- How fresh is the directory? Count 404s after the first full run.
- Scheduled-run time (currently 12:00 UTC).
