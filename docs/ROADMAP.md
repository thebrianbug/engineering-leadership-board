# Roadmap and working notes

What's decided and why, and what's next. Remove steps once they're done; date every decision.

## 1. Purpose

1. **Phase 1: one reader, one profile.** A daily digest of remote engineering leadership roles that pass a reader's profile. Cheap to run.
2. **Public board, maybe later.** A free board for engineering leaders, screened on real requirements.

**Phase 1 is done when** a week of daily digests surfaces **at least 5 passing roles the reader wouldn't have found otherwise**, and a hand spot-check of 10 verdicts agrees with the board. Until then, fix the screen before building more.

## 2. Decisions

| Decision | Why |
|---|---|
| Ingest **all leadership levels**, filter per reader (2026-12-09) | Which levels fit depends on the reader; the profile decides, so one ingest serves everyone |
| **Bun + TypeScript, Postgres (Supabase)** (2026-12-09) | Bun runs TS directly with a built-in test runner and Postgres client. A daily GitHub Actions run can't keep a SQLite file between runs |
| **Claude Opus 5.5, low effort, Zod structured output, server-side refusal fallback** (2026-12-09) | Schema-valid JSON every time; low effort keeps extraction cheap |
| **Extraction is profile-independent; screening is rules in code** (2026-12-09) | One extraction serves any reader. Rules are free, deterministic, testable, and re-run daily |
| **Every fact carries a quote; code verifies it** (2026-12-09) | Auditability over accuracy. A fail resting on an unverified quote drops to stretch |
| **Optional filters are labels by default** (2026-12-09) | Contract roles and larger orgs can still fit, so `fullTimeOnly` and `orgSizeMax` are off unless set |
| **Ranking-only signals** (2026-12-09): niche, pay at or above target, a profile language wanted, freshness | Useful for ordering, too unreliable to filter on |
| **GitHub Actions cron, Resend email; no LinkedIn, nothing behind a login** (2026-12-09) | Runs without a laptop on, on free tiers. Every fact stays checkable from a public source |
| **Open source (MIT); reader data out of the repo** (2026-12-09) | The reader's profile and hand-picked companies live in gitignored `config/` files with tracked examples; the daily run gets the profile from the `PROFILE_JSON` secret. Tests screen with a neutral profile (`test/reader.ts`), and the example profile is a deliberately different reader. `test/repo.test.ts` fails on private terms in committable files |
| **Every reader-specific rule lives in the profile, validated by a strict Zod schema** (2026-12-09) | One code path serves any reader, and a typo fails loudly instead of silently loosening the screen. No per-run filter flags: edit the profile |
| **Remote roles only** (2026-12-09) | On-site and hybrid postings are skipped before extraction and fail in the screen. Supporting on-site search would need location matching the board doesn't do |
| **Only permanent extraction failures are marked as attempted** (2026-12-09) | Refusals, truncation, and invalid requests would repeat on the same text. Rate limits, overloads, network, and credential errors retry next run |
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
- AI cost on Opus 5.5 ($4 / $20 per M tokens): ~$13 for a first full pass of ~600 postings, ~$0.50 to $1.50 a day after. Haiku 5.5 would be under $1 and pennies. Everything else is free tiers. `--max-extract` (default 100) is the brake.

## 5. Next steps

### Phase 1: single-reader version (in progress)

- [ ] Supabase project and `DATABASE_URL`; Claude credentials (`ant auth login`, or `ANTHROPIC_API_KEY`)
- [ ] `bun run migrate`, then `bun run import-directory --seeds-only`
- [ ] First AI run: `bun src/run.ts --companies=5 --max-extract=10 --no-email`; save a couple of the responses as extraction fixtures
- [ ] Spot-check those 10 verdicts by hand; every disagreement becomes a test case or a prompt fix
- [ ] Import the full directory and let `--max-extract` work through the backlog
- [ ] Resend sender; Actions secrets (including `PROFILE_JSON`); one manual run (`gh workflow run daily.yml`), then uncomment the schedule in `.github/workflows/daily.yml`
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
- **Titles mislead in both directions.** Assistants to a CTO and go-to-market engineering roles look like engineering leadership; an engineering manager for a design systems team looks like design. Every real false hit goes into `test/titles.test.ts`.
- **Don't trust location tags.** Only structured `workplaceType` is used before the AI step; the AI judges remote status from the text.
- **A fail needs a real quote, even for rules about the title.** A null quote quietly drops a fail to stretch, so title-based rules quote the title.
- **Decode every HTML entity, not a hand-picked few.** An undecoded `&eacute;` breaks quote verification, because Claude quotes the decoded text.
- **Look at real samples before trusting a filter or an example.** A small capture of real responses found three title false hits and an example board with zero jobs.
- **Public repos lose scheduled workflows** after 60 days without repo activity. If the digest stops, check whether Actions disabled the schedule.

## 8. Open questions

- Is the extraction prompt right? Unknown until the first spot-check.
- How fresh is the directory? Count 404s after the first full run.
