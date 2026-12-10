# Fixtures

Real responses from each external source, saved so the parsers can be tested and debugged without a network. `test/sources.test.ts` parses every file here and snapshots the result in `test/__snapshots__/`.

| File | Source | Parsed by |
|---|---|---|
| `greenhouse-*.json` | `boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true` | `parseBoard` in `src/sources.ts` |
| `ashby-*.json` | `api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true` | `parseBoard` |
| `lever-*.json` | `api.lever.co/v0/postings/{slug}?mode=json` | `parseBoard` |
| `lastround-directory.csv` | The LastRound AI ATS company directory | `parseDirectory` in `src/directory.ts` |
| `extractions.json` | Model extractions of leadership postings from the same example boards (`bun run capture-extractions`, about 10 model calls) | `test/extractions.test.ts`: schema, quote checks, office placement, and screen verdicts, snapshotted |

**Refresh:** `bun run capture-fixtures` (or `bun run capture-extractions` after a prompt or schema change), then `bun test --update-snapshots`, then read the snapshot diff before committing it. Changes there show what a vendor changed and what the parser now makes of it.

**What's kept:** boards from `config/seeds.example.json` only. Extraction fixtures cut posting text at 3,000 characters, and the model reads the same cut text. Each file keeps a handful of jobs chosen to cover the parser's cases (leadership titles, Ashby compensation and unlisted jobs, Lever lists and multiple locations, Greenhouse escaped entities), with every field as the vendor sent it. Text longer than 1,500 characters is cut at a paragraph or line break, so postings are quoted only briefly; anything that depends on a full posting belongs in a hand-written test instead.

**When a live run misparses something:** save that board's response here (or add the job to an existing file), add a test for the case, then fix the parser.

Job postings belong to their employers. The directory sample is from LastRound AI's hiring data, CC BY 4.0.
