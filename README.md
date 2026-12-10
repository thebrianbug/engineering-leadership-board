# Engineering Leadership Board

Open remote engineering leadership roles (Engineering Manager, Director, Head of, VP), screened against what actually decides fit, not just the title.

Most leadership postings say more than their titles. "VP of Engineering" can mean a lithium plant. "Remote" can mean four days a week in New York. "10+ years" can mean in software or in management, and a keyword filter can't tell which. This board reads each posting with Claude, pulls out the facts that decide fit, shows the exact sentence each fact came from, and checks in code that the sentence is really there. Then it screens each role against your profile and reports **pass**, **stretch**, or **fail**, with the reasons.

Inspired by [SoundHerald's VP Talent Board](https://jobs.soundherald.com/), built for engineering leaders.

**Scope:** remote roles only, in companies whose jobs are on Greenhouse, Ashby, or Lever. On-site and hybrid roles are skipped, not screened.

**Status:** single-reader version, scaffolded 2026-12-09. Fetching, title prefilter, screen, and digest are tested on live boards; the AI extraction is written but hasn't had its first real run. One daily email, no web UI. Plan and decisions: [docs/ROADMAP.md](docs/ROADMAP.md).

## Quick start

Needs [Bun](https://bun.sh), a Postgres database (a free Supabase project works), and Claude API access.

```sh
bun install
cp .env.example .env                                  # set DATABASE_URL
cp config/profile.example.json config/profile.json    # your screen (gitignored)
cp config/seeds.example.json config/seeds.json        # companies to check first (gitignored)
bun run migrate                                       # create tables
bun run import-directory                              # seeds + ~9.9k companies (--seeds-only for just the seeds)
ant auth login                                        # or set ANTHROPIC_API_KEY in .env

# Small first run: 5 seed companies, 10 AI reads, digest saved to out/
bun src/run.ts --companies=5 --max-extract=10 --no-email
```

Check that digest against your own reading of the postings before trusting it. Full daily run: `bun run daily`.

| Flag | Effect |
|---|---|
| `--companies=N` | Only the first N companies (seeds first) |
| `--max-extract=N` | Cap AI reads this run (default 100): the cost brake |
| `--no-extract` | Fetch and store only, no AI |
| `--no-email` | Save the digest to `out/` instead of sending |

## How it works

```
companies ─► fetch boards ─► title prefilter ─► store + diff ─► AI extraction ─► verify quotes ─► screen ─► digest
 (free)        (free)           (free)            (free)        (new/changed     (free)          (free)     (email)
                                                                 postings only)
```

1. **Companies.** Your `config/seeds.json`, checked first, plus the [LastRound AI ATS company directory](https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data): ~9.9k companies with their Greenhouse, Ashby, or Lever board IDs.
2. **Fetch** (`src/sources.ts`). Each vendor's public job board API, about 20 boards at a time. No keys, no scraping.
3. **Title prefilter** (`src/titles.ts`). Keeps engineering leadership titles, plus families like Developer Productivity and Engineering Effectiveness and any you add in `extraTitleFamilies`; drops HR, product, design, sales, hardware. Roles the job board marks on-site or hybrid are skipped before the AI step.
4. **Store and diff** (`db/schema.sql`). Posting text is hashed; only new or changed postings go to Claude. Postings gone from a board that fetched fine are marked closed.
5. **Extract** (`src/extract.ts`). Claude returns the facts that decide fit, each with a word-for-word quote: function, level, years leading vs. total, managing managers, required certifications, whether the job centers on one stack, real remote status and countries, pay, company stage, product domain, employment type, travel, org size, specialist background, role focus, languages. It records only what the posting says, so one extraction serves any reader.
6. **Verify.** A quote counts only if it's in the posting (ignoring whitespace and curly punctuation). A fail resting on an unverified quote drops to "stretch, check by hand."
7. **Screen** (`src/screen.ts`). Plain rules against your profile, re-run on every open posting each run, so a profile change applies everywhere at no cost.
8. **Digest** (`src/digest.ts`). New passes and stretches, best first, with reasons and quotes, linking to the employer's own posting.

## Your profile

`config/profile.json` holds every reader-specific choice; `src/profile.ts` documents each field and rejects unknown or missing keys.

| Fails or stretches on | Profile fields |
|---|---|
| Years leading asked for: up to your years + 1.5 passes, + 3.5 stretches, more fails if required | `leadershipYears` |
| Total years more than yours + 2 (stretch) | `totalYears` |
| Managing managers required | `managesManagers` |
| Hiring limited to countries you can't be hired in | `countries` |
| Main deliverable on a stack you haven't shipped; a required specialty you don't have | `knownStack`, `knownSpecialties` |
| Level, and Head / VP / CTO by company stage | `rejectedLevels`, `executiveStages` |
| Travel; role focus (e.g. Scrum ceremony roles) | `maxTravelPercent`, `rejectedFocus` |
| Optional: contract roles, org size, pay floor (labels or ranking only until set) | `fullTimeOnly`, `orgSizeMax`, `minComp` |

Always: hybrid and on-site roles, required certifications, and non-software roles fail. Ranking only, never a filter: product domain in your `niches` (optionally AI products only, `nicheAiOnly`), posted pay at or above `targetComp`, a spoken language in `languages` wanted, and freshness (older than 60 days ranks lower). Pay is compared only when posted in your `currency`. `extraTitleFamilies` adds title phrases for the prefilter to keep.

## Configuration

`.env` (see `.env.example`): `DATABASE_URL`; `ANTHROPIC_API_KEY` (or `ant auth login` locally); optional `EXTRACT_MODEL` (default `claude-opus-5-5`); `RESEND_API_KEY`, `DIGEST_FROM`, `DIGEST_TO` to email the digest instead of saving it to `out/`.

The daily GitHub Actions run (`.github/workflows/daily.yml`) ships with its schedule off; uncomment it once set up. It needs the same values as repository secrets, plus `PROFILE_JSON`: the contents of your `config/profile.json`, so your screen is never committed. Actions logs are public on a public repo, so the run logs counts only. GitHub turns off scheduled workflows after 60 days without repo activity; re-enable it in the Actions tab if the digest stops.

## Tests

```sh
bun test                    # unit tests, no network needed
bun run check               # typecheck
bun run capture-fixtures    # refresh the saved vendor responses, then: bun test --update-snapshots
```

Parsers run against real Greenhouse, Ashby, Lever, and directory responses saved in [`test/fixtures/`](test/fixtures/README.md), with the parsed output snapshotted, so a parser problem can be reproduced and fixed offline. Screen tests are modeled on real postings judged by hand and screen with a neutral test profile (`test/reader.ts`). When a live run gets a title or verdict wrong, that case goes into `test/` before the fix. `test/repo.test.ts` also checks the docs' style and, where `config/private-terms.txt` or `config/seeds.json` exists, that no tracked file contains those private terms.

## Data and credits

- Company directory: [LastRound AI hiring data](https://datahub.io/lastroundai-hiring-data/lastroundai-hiring-data), CC BY 4.0.
- Job data comes from each employer's own public job board. Every listing links back to the employer; confirm details there before applying.
- No LinkedIn data and nothing behind a login.

## License

[MIT](LICENSE).
