# Engineering Leadership Board

Open engineering leadership roles (Engineering Manager, Director, Head of, VP), screened against what actually decides fit, not just the title.

Most leadership postings say more than their titles. "VP of Engineering" can mean a lithium plant. "Remote" can mean four days a week in New York. "10+ years" can mean in software or in management, and a keyword filter can't tell which. This board reads each posting with Claude, pulls out the facts that decide fit, shows the exact sentence each fact came from, and checks in code that the sentence is really there. Then it screens each role against a profile and reports **pass**, **stretch**, or **fail**, with the reasons.

Inspired by [SoundHerald's VP Talent Board](https://jobs.soundherald.com/), built for engineering leaders.

## Status

**Single-reader version, scaffolded 2026-12-09.** One reader's profile, one daily email, no web UI.

| Part | State |
|---|---|
| Fetch Greenhouse, Ashby, Lever boards | Working; tested on live boards |
| Title prefilter | Working; tests include false hits from the first live run |
| AI extraction with verified quotes | Written; not yet run (needs API credentials) |
| Screen (pass / stretch / fail) | Working; tested on hand-judged cases |
| Daily digest email | Working (saves to `out/` until Resend is set up) |
| Daily schedule | GitHub Actions workflow written; repo not on GitHub yet |

**Done means:** one week of daily digests that surface at least 5 passing roles at companies the reader didn't already know. If it doesn't, stop. A public board comes only after that, and only if it's useful to a few peers too.

## Quick start

Needs [Bun](https://bun.sh), a Postgres database (a free Supabase project works), and Claude API access.

```sh
bun install
cp .env.example .env            # set DATABASE_URL
cp config/profile.example.json config/profile.json   # your screen (gitignored)
cp config/seeds.example.json config/seeds.json       # companies you want watched first (gitignored)
bun run migrate                 # create tables
bun run import-directory        # seed companies + ~9.9k from the directory (--seeds-only for just the seeds)
ant auth login                  # or set ANTHROPIC_API_KEY in .env

# Small first run: 5 seed companies, 10 AI reads, digest saved to out/
bun src/run.ts --companies=5 --max-extract=10 --no-email
```

Check the digest in `out/` against your own reading of those postings before trusting it.

Full daily run: `bun run daily`.

| Flag | Effect |
|---|---|
| `--companies=N` | Only the first N companies (seeds first) |
| `--max-extract=N` | Cap AI reads this run (default 100); the cost brake |
| `--no-extract` | Fetch and store only, no AI |
| `--no-email` | Save the digest to `out/` instead of sending |
| `--full-time-only` | Fail contract, fractional, and part-time roles (by default they're only labeled) |
| `--org-size-max=SIZE` | `team`, `multi-team`, or `org`: anything bigger becomes a stretch (by default org size is only labeled) |

## How it works

```
companies ─► fetch boards ─► title prefilter ─► store + diff ─► AI extraction ─► verify quotes ─► screen ─► digest
 (free)        (free)           (free)            (free)        (new/changed     (free)          (free)     (email)
                                                                 postings only)
```

1. **Companies.** `config/seeds.json` holds your hand-picked companies, checked first each run. The [LastRound AI ATS company directory](https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data) adds ~9.9k companies with their Greenhouse, Ashby, or Lever board IDs.
2. **Fetch** (`src/sources.ts`). Each vendor's public job board API, about 20 boards at a time. No keys, no scraping.
3. **Title prefilter** (`src/titles.ts`). Keeps engineering leadership titles and drops obvious non-matches (HR, product management, sales, hardware). Roles whose job board marks them on-site or hybrid are stored but skipped before the AI step.
4. **Store and diff** (`db/schema.sql`). Each posting's text is hashed. New or changed postings get read; postings missing from a board that fetched fine are marked closed.
5. **Extract** (`src/extract.ts`). Claude reads the posting and returns structured facts, each with a word-for-word quote: software or not, level, years leading vs. total, managing managers (required / preferred), required certifications, whether the main deliverable centers on a specific stack, real remote status and countries, pay, company stage, niche fit, employment type, travel, org size, specialist background, role focus (people and delivery, agile ceremony, flow, developer productivity, architecture), and languages wanted. Extraction records only what the posting says, so the same data works for any reader.
6. **Verify.** A quote counts only if it appears in the posting (ignoring whitespace and curly punctuation). A fail that rests on an unverified quote drops to "stretch, check by hand." Auditability over accuracy.
7. **Screen** (`src/screen.ts` with your `config/profile.json`). Plain rules, re-run on every open posting each day, so changing the profile applies everywhere at no cost.
8. **Digest** (`src/digest.ts`). New passes and stretches, best first, each with its reasons and quotes, linking to the employer's own posting.

### The screen

| Rule | Pass | Stretch | Fail |
|---|---|---|---|
| Software engineering leadership | yes | | no |
| Years leading teams required | ≤ 5 | 6–7, or 8+ only preferred | 8+ required |
| Total years | | more than profile + 2 | |
| Managing managers | not stated or preferred | | required |
| Required certification / clearance | none | | any |
| Main deliverable on an unfamiliar stack | no | | yes |
| Remote | fully remote, or remote with travel | unclear | hybrid or on-site |
| Countries | US or unrestricted | | limited elsewhere |
| Level × company stage | EM and Director anywhere; Head / VP / CTO at early stage | Head / VP / CTO at growth or unknown stage | Head / VP / CTO at late or public; SVP |
| Travel | ≤ 20% | | more than 20% |
| Specialist background | none, or one in the profile | only preferred | required and not in the profile (e.g. ML research) |
| Role focus | people and delivery, flow, developer productivity, architecture | | Scrum / SAFe ceremony |

**Optional filters** (off by default; turn on in `config/profile.json` or per run):

| Setting | Off (default) | On |
|---|---|---|
| `fullTimeOnly` / `--full-time-only` | Contract, fractional, part-time roles get a label | They fail |
| `orgSizeMax` / `--org-size-max=SIZE` | Org size gets a label ("Leads an org (51-150 engineers)") | Anything bigger than SIZE is a stretch |
| `minComp` | Pay only affects ranking | Posted max below it is a stretch |

**Ranking only, never a filter:** AI in regulated, high-stakes professional work (legal, insurance, finance, healthcare, compliance); posted pay at or above the profile's target; a spoken language in the profile wanted (e.g. Spanish); newer postings above ones older than 60 days (which also get a label).

Title prefilter also keeps the target families that don't read as classic leadership titles: Developer Productivity / Experience, Engineering Effectiveness / Enablement, AI Enablement, Flow Engineer, Director / Head of Agile, Delivery, or Engineering Operations. The AI's role-focus read then separates flow from ceremony.

## Cost

| Item | Cost |
|---|---|
| Job board APIs, company directory | Free |
| Claude, first full pass (a few hundred remote-ish leadership postings) | Roughly $10–15 on Claude Opus 5.5; under $1 on Claude Haiku 5.5 |
| Claude, daily after that (new or changed postings only) | Roughly $0.50–1.50 a day on Opus 5.5; pennies on Haiku 5.5 |
| Database, schedule, email | Free tiers |

Default model is `claude-opus-5-5` at low effort, with server-side refusal fallback on. Set `EXTRACT_MODEL=claude-haiku-5-5` to compare on the same postings; switch only if it makes the same calls.

## Configuration

`.env` (see `.env.example`):

| Variable | Needed for |
|---|---|
| `DATABASE_URL` | Everything |
| `ANTHROPIC_API_KEY` | AI extraction (or `ant auth login` locally) |
| `EXTRACT_MODEL` | Optional model override |
| `RESEND_API_KEY`, `DIGEST_FROM`, `DIGEST_TO` | Emailing the digest; without them it's saved to `out/` |

The daily GitHub Actions run (`.github/workflows/daily.yml`) needs the same values as repository secrets, plus `PROFILE_JSON`: the contents of your `config/profile.json`, so your screen never has to be committed.

## Project layout

```
src/
  run.ts        daily pipeline and CLI flags
  sources.ts    Greenhouse, Ashby, Lever fetchers
  titles.ts     title prefilter and level
  extract.ts    Claude extraction schema, prompt, quote verification
  screen.ts     pass / stretch / fail rules
  profile.ts    the profile shape and loader
  digest.ts     email rendering and sending
  text.ts       HTML to text, normalization, hashing
  db.ts         Postgres connection
db/schema.sql   tables
scripts/        migrate, import-directory
config/        profile and seed examples; your own copies are gitignored
test/           title and screen tests from real cases
```

## Tests

```sh
bun test        # unit tests
bun run check   # typecheck
```

Screen tests are modeled on roles judged by hand: an AI-for-underwriting Director role should pass; a lithium miner's VP of Engineering, a "remote" role that requires NYC office days, a Rails-monolith migration, and a public-company VP asking for 10+ years should fail. When a live run gets a title or verdict wrong, that case goes into `test/` before the fix.

## Roadmap

Full plan, decisions, tested data sources, costs, and next steps: [docs/ROADMAP.md](docs/ROADMAP.md).

1. **Now:** first real run, spot-check 10 verdicts by hand, then daily.
2. **Batch API** for the first big pass (half price).
3. **Discovery** beyond the directory: Himalayas, HN "Who is hiring," resolving new companies to their job boards.
4. **Signals:** funding (SEC EDGAR Form D), new CTO / VP Engineering hires (news), and hiring surges from the board's own daily diffs.
5. **Public board**: open roles filterable by level, signals, each verdict shown with its quotes, readers set their own profile. Only if steps 1–4 prove useful.

## Data and credits

- Company directory: [LastRound AI hiring data](https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data), CC BY 4.0.
- Job data comes from each employer's own public job board. Every listing links back to the employer; confirm details there before applying.
- No LinkedIn data and nothing behind a login.

## License

[MIT](LICENSE).
