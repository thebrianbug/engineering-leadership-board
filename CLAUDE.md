# Engineering Leadership Board

Start with docs/ROADMAP.md (decisions, next steps, lessons) and keep it current: check off steps, date new decisions, add lessons.

Bun + TypeScript. Postgres via Bun's built-in `SQL` (Supabase in production). Claude via `@anthropic-ai/sdk` (`beta.messages.parse` + Zod for structured output). See README.md.

## Rules

- **Built from scratch.** No code, data, prompts, or design specifics from any contributor's current or former employer.
- **Public sources only.** Companies' own public job board APIs, open datasets with their licenses honored (credit LastRound AI), official government data. Never LinkedIn or anything behind a login.
- **Extraction stays profile-independent.** `src/extract.ts` records what a posting says; all judgment about a particular reader lives in `src/screen.ts` + the reader's profile.
- **Every fact carries its quote, and code verifies the quote.** Don't add a screen rule that fails a role without a quote to check.
- **Cost brake:** only new or changed postings reach Claude, capped by `--max-extract`. Don't add per-run AI calls over unchanged data.
- **Tests from real cases.** When a run gets a title or verdict wrong, add that case to `test/` before fixing it. Tests screen with `config/profile.example.json`, never a personal profile.
- Bun's `SQL` serializes objects to JSON itself: pass objects for `jsonb`, never `JSON.stringify(...)` (that stores a string).
- **This repo is public. Keep anything about a particular reader out of tracked files.** The reader's profile (`config/profile.json`), hand-picked companies (`config/seeds.json`), and private working notes (`CLAUDE.local.md`) are gitignored. Names, target companies, pay, deadlines, employment history, and employer names never go in code, comments, tests, docs, or commit messages. Test fixtures use generic company names.

## Conventions

- **No em dashes, and no " - " asides, in anything a person reads** (README, docs, digest copy, any public page). Use colons, commas, or separate sentences.
- **Use the built-in file tools** (Read, Edit, Write) for file changes, not Python or ad hoc scripts.
- **Recommend, don't survey.** When there's a choice, give one recommendation and the reason; ask only when the answer is genuinely the maintainer's call.

## The profile

`src/profile.ts` defines the `Profile` shape and loads `config/profile.json`, falling back to `config/profile.example.json`. The daily Actions run gets the profile from the `PROFILE_JSON` secret.
