# Engineering Leadership Board

Start with docs/ROADMAP.md (decisions, next steps, lessons) and keep it current: remove steps once done, date new decisions, add lessons.

Bun + TypeScript. Postgres via Bun's built-in `SQL` (Supabase in production). AI extraction via the `openai` SDK against any OpenAI-compatible provider, Gemini by default (`chat.completions.parse` + Zod for structured output). See README.md.

## Rules

- **Built from scratch.** No code, data, prompts, or design specifics from any contributor's current or former employer.
- **Public sources only.** Companies' own public job board APIs, open datasets with their licenses honored (credit LastRound AI), official government data. Never LinkedIn or anything behind a login.
- **Extraction stays profile-independent.** `src/extract.ts` records what a posting says; all judgment about a particular reader lives in `src/screen.ts` + the reader's filters, which the board runs in the browser.
- **Nothing about a reader on the server.** Filters live in the reader's browser. Code the board imports (`src/countries.ts`, `extraction.ts`, `group.ts`, `match.ts`, `profile.ts`, `screen.ts`, `types.ts`) imports nothing Bun-only or AI-related.
- **Every fact carries its quote, and code verifies the quote.** Don't add a screen rule that fails a role without a quote to check.
- **Cost brake:** only new or changed postings reach the model, capped by `--max-extract`. Don't add per-run AI calls over unchanged data.
- **Tests from real cases.** When a run gets a title or verdict wrong, add that case to `test/` before fixing it. Tests screen with the neutral profile in `test/reader.ts`, never a personal one.
- Bun's `SQL` serializes objects to JSON itself: pass objects for `jsonb`, never `JSON.stringify(...)` (that stores a string).
- **This repo is public. Keep anything about a particular reader out of tracked files.** Hand-picked companies (`config/seeds.json`) and private working notes (`CLAUDE.local.md`) are gitignored. Names, target companies, pay, deadlines, employment history, and employer names never go in code, comments, tests, docs, or commit messages. Test fixtures use generic company names.

## Conventions

- **No em dashes, and no asides set off by a spaced hyphen, in anything a person reads** (README, docs, the board's copy). Use colons, commas, or separate sentences. `test/repo.test.ts` checks this.
- **The board** (`web/`) is SvelteKit 3 + Svelte 5 + Tailwind 4, its own package with TypeScript 6. Run `bun run check` there after changing it.

## The filters

`src/profile.ts` defines the `Profile` shape (the reader's filters) and the permissive defaults. The board keeps a reader's filters in `localStorage` and screens every role with `src/screen.ts` in the browser. The pipeline stores each extraction's verified quotes (`verified_quotes`) so the board never needs the posting text.
